// Sondeur des illustrations de cartes (#154, PR 3).
//
// Avant : chaque carte en attente montait son propre sondage, une requête
// `select('*')` par carte toutes les 1,8 s pendant 25 s, soit 16 requêtes par
// carte et par visite, onglet caché compris. Ici, tous les abonnés d'une page
// partagent UNE file : une seule requête `in('id', ids)` par échéance, une
// cadence qui ralentit (`PENDING_SCHEDULE`), une pause quand l'onglet est
// caché (le temps caché ne consomme pas le délai d'un abonné), et un minuteur
// qui s'arrête avec le dernier abonné.
//
// Le cœur (`createCardArtPoller`) ne connaît ni React, ni Supabase, ni
// `document` : tout passe par `PollDeps`, ce qui le rend testable sans jsdom.
// `getCardArtPoller` est le seul point qui touche le client Supabase réel, le
// DOM et `setTimeout` ; il construit l'instance à la demande, jamais à
// l'import (le module reste importable côté serveur sans effet de bord).

import { createClient } from '@/lib/supabase/client';
import type { Card } from '@/types';

/** Délais entre deux requêtes d'une carte en attente ; le dernier se répète. */
export const PENDING_SCHEDULE: readonly number[] = [1800, 2500, 3500, 5000, 7000];
/** Borne d'une requête de lecture : au-delà, elle compte comme un échec. */
export const REQUEST_TIMEOUT_MS = 10_000;
/** Le reveal garde une cadence constante : l'utilisateur regarde l'écran d'attente. */
export const REVEAL_SCHEDULE: readonly number[] = [1800];

/** Délai avant la requête suivante ; `attempt` 0 = entre la requête immédiate et la suivante. */
export function scheduleDelay(schedule: readonly number[], attempt: number): number {
  if (schedule.length === 0) throw new RangeError('scheduleDelay: barème vide');
  const index = Math.min(Math.max(0, attempt), schedule.length - 1);
  return schedule[index];
}

export interface PollDeps {
  fetchCards: (ids: string[]) => Promise<Card[]>;
  setTimer: (cb: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  now: () => number;
  isHidden: () => boolean;
  /** Enregistre un écouteur de changement de visibilité ; renvoie le désenregistrement. */
  onVisibilityChange: (cb: () => void) => () => void;
  /**
   * Durée maximale d'une requête (défaut `REQUEST_TIMEOUT_MS`). Une requête qui ne
   * revient jamais est abandonnée comme une erreur : sans cette borne, `inFlight`
   * resterait > 0 et figerait tout le groupe (aucun minuteur, `onReady` jamais appelé).
   */
  requestTimeoutMs?: number;
}

export interface SubscribeOptions {
  /** Temps VISIBLE maximal avant `onReady`, même sans illustration. */
  timeoutMs: number;
  schedule: readonly number[];
  /** Dernière ligne lue, ou `null` si la carte est absente de la réponse. */
  onCard: (card: Card | null) => void;
  /** Une seule fois : illustration présente (`image_url_base`) ou délai écoulé. */
  onReady: () => void;
}

export interface CardArtPoller {
  subscribe: (cardId: string, opts: SubscribeOptions) => () => void;
}

interface Subscription {
  cardId: string;
  opts: SubscribeOptions;
  active: boolean;
  /** Nombre de requêtes auxquelles l'abonné a pris part (échecs compris : jamais de boucle serrée). */
  attempts: number;
  /** Temps visible accumulé hors période courante. */
  visibleMs: number;
  /** Début de la période visible courante, `null` tant que l'onglet est caché. */
  since: number | null;
  /** Numéro de la dernière réponse appliquée : une réponse plus ancienne est ignorée. */
  lastSeq: number;
}

export function createCardArtPoller(deps: PollDeps): CardArtPoller {
  const subs = new Set<Subscription>();
  let hidden = false;
  let timer: unknown = null;
  let hasTimer = false;
  /** Instant (horloge `now`) de la prochaine requête de cadence ; `Infinity` pendant une requête. */
  let nextFetchAt = Infinity;
  let inFlight = 0;
  let seqCounter = 0;
  let immediateQueued = false;
  let stopListening: (() => void) | null = null;

  function clearHandle(): void {
    if (hasTimer) deps.clearTimer(timer);
    hasTimer = false;
    timer = null;
  }

  function elapsed(sub: Subscription, t: number): number {
    return sub.visibleMs + (sub.since !== null ? t - sub.since : 0);
  }

  function isExpired(sub: Subscription, t: number): boolean {
    return elapsed(sub, t) >= sub.opts.timeoutMs;
  }

  function teardownIfEmpty(): void {
    if (subs.size > 0) return;
    clearHandle();
    nextFetchAt = Infinity;
    if (stopListening) {
      stopListening();
      stopListening = null;
    }
  }

  // Les callbacks font des `setState` côté React : une exception de l'un ne doit
  // ni interrompre `settle` ni tuer le sondage des autres abonnés du groupe.
  function notifyCard(sub: Subscription, row: Card | null): void {
    try {
      sub.opts.onCard(row);
    } catch (err) {
      console.error('[card-art-poll] onCard threw', err);
    }
  }

  function finish(sub: Subscription): void {
    if (!sub.active) return;
    sub.active = false;
    subs.delete(sub);
    try {
      sub.opts.onReady();
    } catch (err) {
      console.error('[card-art-poll] onReady threw', err);
    }
    teardownIfEmpty();
  }

  /**
   * Un seul minuteur : prochaine requête de cadence ou prochain délai d'abonné,
   * le plus proche. Un abonné dont le délai est écoulé attend sa lecture finale :
   * tout de suite si aucune requête n'est en cours, sinon c'est la réponse en
   * cours qui le conclura (`settle`), donc aucun minuteur pour lui.
   */
  function schedule(): void {
    clearHandle();
    if (hidden || subs.size === 0) return;
    const t = deps.now();
    let wait = nextFetchAt - t;
    for (const sub of subs) {
      const remaining = sub.opts.timeoutMs - elapsed(sub, t);
      if (remaining > 0) wait = Math.min(wait, remaining);
      else if (inFlight === 0) wait = 0;
    }
    if (wait === Infinity) return;
    timer = deps.setTimer(onTimer, Math.max(0, wait));
    hasTimer = true;
  }

  function onTimer(): void {
    timer = null;
    hasTimer = false;
    const t = deps.now();
    // Délai écoulé : UNE dernière lecture (groupée avec les autres ids actifs)
    // avant `onReady`, pour ne pas rater une illustration écrite entre la
    // dernière échéance et le plafond. `settle` conclut les abonnés expirés.
    let finalRead = false;
    if (inFlight === 0) {
      for (const sub of subs) {
        if (isExpired(sub, t)) finalRead = true;
      }
    }
    if (!hidden && (finalRead || t >= nextFetchAt)) {
      void request();
    } else {
      schedule();
    }
  }

  function groupDelay(): number {
    let delay = Infinity;
    for (const sub of subs) {
      delay = Math.min(delay, scheduleDelay(sub.opts.schedule, sub.attempts - 1));
    }
    return delay;
  }

  function settle(targets: Subscription[], seq: number, rows: Card[] | null): void {
    const byId = new Map<string, Card>();
    if (rows) for (const row of rows) byId.set(row.id, row);
    const t = deps.now();
    for (const sub of targets) {
      if (!sub.active || seq < sub.lastSeq) continue;
      sub.lastSeq = seq;
      sub.attempts += 1;
      if (rows) {
        const row = byId.get(sub.cardId) ?? null;
        notifyCard(sub, row);
        if (row?.image_url_base) {
          finish(sub);
          continue;
        }
      }
      if (isExpired(sub, t)) finish(sub);
    }
    if (inFlight === 0 && subs.size > 0) nextFetchAt = deps.now() + groupDelay();
    schedule();
  }

  /** Rejette si la lecture dépasse `requestTimeoutMs` ; sa réponse tardive est alors ignorée. */
  function withRequestTimeout(read: Promise<Card[]>): Promise<Card[]> {
    const ms = deps.requestTimeoutMs ?? REQUEST_TIMEOUT_MS;
    return new Promise<Card[]>((resolve, reject) => {
      const handle = deps.setTimer(() => reject(new Error(`lecture sans réponse après ${ms} ms`)), ms);
      read.then(
        (value) => {
          deps.clearTimer(handle);
          resolve(value);
        },
        (err: unknown) => {
          deps.clearTimer(handle);
          reject(err);
        },
      );
    });
  }

  async function request(): Promise<void> {
    if (hidden || subs.size === 0) return;
    const targets = [...subs];
    const ids = [...new Set(targets.map((sub) => sub.cardId))];
    const seq = ++seqCounter;
    inFlight += 1;
    // Pas de requête de cadence pendant celle-ci ; les délais d'abonnés restent armés.
    nextFetchAt = Infinity;
    schedule();

    let rows: Card[] | null = null;
    try {
      rows = await withRequestTimeout(deps.fetchCards(ids));
    } catch (err) {
      // Un rejet (réseau, RLS, SW) ne doit jamais figer le sondage : on le
      // consigne et on retente à l'échéance suivante.
      console.error('[card-art-poll] fetch failed', err);
    }
    inFlight -= 1;
    settle(targets, seq, rows);
  }

  function onVisibility(): void {
    const nowHidden = deps.isHidden();
    if (nowHidden === hidden) return;
    hidden = nowHidden;
    const t = deps.now();
    if (hidden) {
      for (const sub of subs) {
        if (sub.since !== null) {
          sub.visibleMs += t - sub.since;
          sub.since = null;
        }
      }
      clearHandle();
    } else {
      for (const sub of subs) sub.since = t;
      void request();
    }
  }

  function subscribe(cardId: string, opts: SubscribeOptions): () => void {
    if (subs.size === 0) {
      hidden = deps.isHidden();
      stopListening = deps.onVisibilityChange(onVisibility);
    }
    const sub: Subscription = {
      cardId,
      opts,
      active: true,
      attempts: 0,
      visibleMs: 0,
      since: hidden ? null : deps.now(),
      lastSeq: 0,
    };
    subs.add(sub);

    // Requête immédiate différée d'une micro-tâche : les abonnements d'une même
    // passe de rendu partent ensemble dans une seule requête groupée, et un
    // montage / démontage / remontage (StrictMode) n'en émet qu'une.
    if (!hidden && !immediateQueued) {
      immediateQueued = true;
      void Promise.resolve().then(() => {
        immediateQueued = false;
        return request();
      });
    }

    return () => {
      if (!sub.active) return;
      sub.active = false;
      subs.delete(sub);
      teardownIfEmpty();
    };
  }

  return { subscribe };
}

let instance: CardArtPoller | null = null;

/** Instance partagée de la page, liée au client Supabase réel ; créée au premier appel. */
export function getCardArtPoller(): CardArtPoller {
  if (instance) return instance;
  const supabase = createClient();
  instance = createCardArtPoller({
    fetchCards: async (ids) => {
      // La requête réseau est aussi annulée à la borne du sondeur (`requestTimeoutMs`).
      const { data, error } = await supabase
        .from('cards')
        .select('*')
        .in('id', ids)
        .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT_MS));
      if (error) throw new Error(error.message);
      return (data ?? []) as Card[];
    },
    setTimer: (cb, ms) => setTimeout(cb, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    now: () => Date.now(),
    isHidden: () => document.hidden,
    onVisibilityChange: (cb) => {
      document.addEventListener('visibilitychange', cb);
      return () => document.removeEventListener('visibilitychange', cb);
    },
  });
  return instance;
}
