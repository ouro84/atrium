// components/atelier/etabli/Etabli.tsx
// L'établi du graveur (issue #194, PR c ; prototype e3, tour 8) : la page de l'Atelier. Conteneur
// client qui remplace AtelierForm : état contrôlé du bon (EtabliSheet) et de la plaque témoin
// (EtabliPlate), ligne « requis », erreurs et focus du premier champ fautif, vignette mobile, puis
// soumission : même `fetch` de POST /api/generate et mêmes messages qu'AtelierForm, la passation
// (EtabliHandoff : la plaque témoin glisse jusqu'à la place de celle du graveur), puis
// RevealOverlay avec l'indice du cartel (`hint`) et l'entrée continue. Le bon reste monté et
// masqué sous l'overlay : un échec rend la saisie intacte. Le cabinet (CabinetWall) est le calque
// fixe de la page, sous le contenu, au-dessus du décor de l'app.

'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import type { Category } from '@/types';
import type { RevealHint } from '@/lib/reveal';
import { TYPE_LABELS } from '@/lib/card-types';
import {
  buildGeneratePayload,
  etabliHint,
  missingFields,
  needText,
  parseHours,
  pvForHours,
  type EtabliFields,
} from '@/lib/atelier/etabli';
import { CabinetWall } from '../CabinetWall';
import { RevealOverlay, type GenerateResponse } from '../RevealOverlay';
import { EtabliHandoff } from './EtabliHandoff';
import { EtabliPlate } from './EtabliPlate';
import { EtabliSheet } from './EtabliSheet';
import styles from './EtabliLayout.module.css';

const TITLE_ERROR = 'Donne un titre au projet.';
const CATEGORY_ERROR = 'Choisis une catégorie : elle donne son type à la carte.';
const NETWORK_ERROR = 'Impossible de contacter le serveur. Vérifie ta connexion.';

const EMPTY_FIELDS: EtabliFields = {
  title: '',
  category: '',
  rarity: '',
  hoursRaw: '',
  comment: '',
  family: '',
  register: '',
};

/** Le bureau commence à 768 px (même palier que Etabli.module.css et `md:`). */
const DESKTOP_QUERY = '(min-width: 768px)';
/** Vignette au pointeur : délai de secours quand un pointerup n'est suivi d'aucun clic. */
const GESTURE_FALLBACK_MS = 400;

function subscribeViewport(onChange: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => {};
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener?.('change', onChange);
  return () => query.removeEventListener?.('change', onChange);
}

/** `true` sous 768 px. Sans `matchMedia` (jsdom), ni mobile ni bureau : aucune vignette. */
function isMobileViewport(): boolean {
  return typeof window.matchMedia === 'function' && !window.matchMedia(DESKTOP_QUERY).matches;
}

function isDesktopViewport(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(DESKTOP_QUERY).matches;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const noop = () => {};

/** Le même appel qu'AtelierForm : seuls les champs renseignés partent (buildGeneratePayload). */
function postGenerate(fields: EtabliFields): Promise<GenerateResponse> {
  return fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildGeneratePayload(fields)),
  })
    .then(async res => {
      const data = (await res.json()) as { cardId?: string; status?: 'HAND' | 'DECK'; error?: string };
      if (!res.ok) return { error: data.error ?? 'Erreur inconnue' };
      return { cardId: data.cardId!, status: data.status! };
    })
    .catch(() => ({ error: NETWORK_ERROR }));
}

interface Reveal {
  request: Promise<GenerateResponse>;
  hint: RevealHint | null;
}

/** La passation en cours : d'où part la plaque, et le reveal à monter à l'arrivée. */
interface Handoff {
  from: DOMRect;
  reveal: Reveal;
  reduced: boolean;
}

export function Etabli({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [values, setValues] = useState<EtabliFields>(EMPTY_FIELDS);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [needAlert, setNeedAlert] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  const [compactWanted, setCompactWanted] = useState(false);
  const isMobile = useSyncExternalStore(subscribeViewport, isMobileViewport, () => false);

  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const sheetSlotRef = useRef<HTMLDivElement>(null);
  // Garde synchrone de la soumission : Entrée puis clic dans le même instant ne partent qu'une fois.
  const busyRef = useRef(false);
  const focusSubmitRef = useRef(false);
  // Vignette au pointeur : la plaque ne se réduit qu'à la fin du geste (après le clic) : réduire au
  // pointerdown déplacerait le bon sous le doigt et le clic tomberait ailleurs.
  const pointerActiveRef = useRef(false);
  const compactPendingRef = useRef(false);
  const pointerTimerRef = useRef<number | null>(null);

  const busy = reveal !== null;
  const compact = compactWanted && isMobile && !busy;
  const chosen = categories.find(c => c.name === values.category) ?? null;
  const missing = missingFields(values.title, values.category || null);
  const need = needText(missing, needAlert);

  // Bureau : le titre a le focus à l'arrivée (prototype) ; au téléphone, le clavier ne s'ouvre pas seul.
  useEffect(() => {
    if (isDesktopViewport()) titleRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    function release(delay: number) {
      if (!pointerActiveRef.current) return;
      if (pointerTimerRef.current !== null) window.clearTimeout(pointerTimerRef.current);
      pointerTimerRef.current = window.setTimeout(() => {
        pointerTimerRef.current = null;
        pointerActiveRef.current = false;
        // Soumis pendant le geste : la salle ne bouge plus sous la passation.
        if (!compactPendingRef.current || busyRef.current) return;
        compactPendingRef.current = false;
        setCompactWanted(true);
      }, delay);
    }
    // Le geste finit au clic (au tactile, Chrome le distribue dans une tâche après pointerup : réduire
    // dès pointerup ferait tomber le clic sur ce qui a glissé sous le doigt) ou à l'annulation (défilement).
    // Filet : un pointerup sans clic libère après GESTURE_FALLBACK_MS.
    const onClick = () => release(0);
    const onCancel = () => release(0);
    const onUp = () => release(GESTURE_FALLBACK_MS);
    window.addEventListener('click', onClick);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('click', onClick);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('pointerup', onUp);
      if (pointerTimerRef.current !== null) window.clearTimeout(pointerTimerRef.current);
    };
  }, []);

  function handleSheetPointerDown() {
    if (pointerTimerRef.current !== null) window.clearTimeout(pointerTimerRef.current);
    pointerTimerRef.current = null;
    pointerActiveRef.current = true;
  }

  function handleInteract() {
    if (busyRef.current || !isMobileViewport()) return;
    if (pointerActiveRef.current) compactPendingRef.current = true;
    else setCompactWanted(true);
  }

  /** Plaque grande, puis focus sur le titre une fois rendu (en vignette, le cartouche est masqué). */
  function focusTitle() {
    compactPendingRef.current = false;
    if (compact) flushSync(() => setCompactWanted(false));
    else setCompactWanted(false);
    titleRef.current?.focus();
  }

  function patch(next: Partial<EtabliFields>) {
    setValues(prev => ({ ...prev, ...next }));
    if (next.title !== undefined && next.title.trim()) setTitleError(null);
    if (next.category) setCategoryError(null);
  }

  function handleSubmit() {
    if (busyRef.current) return;
    setSubmitError(null);
    if (missing.length > 0) {
      setNeedAlert(true);
      setTitleError(missing.includes('title') ? TITLE_ERROR : null);
      setCategoryError(missing.includes('category') ? CATEGORY_ERROR : null);
      if (missing[0] === 'title') focusTitle();
      else focusCategory();
      return;
    }
    busyRef.current = true;
    setNeedAlert(false);
    setTitleError(null);
    setCategoryError(null);
    startReveal({ request: postGenerate(values), hint: etabliHint(chosen, values.rarity) });
  }

  // La passation : la plaque est mesurée telle qu'elle est (vignette ou pleine) avant que rien ne
  // bouge ; la salle reste peinte, inerte, sous le mur de la passation jusqu'à l'arrivée.
  function startReveal(next: Reveal) {
    const from = rootRef.current?.querySelector('[data-etabli-plate]')?.getBoundingClientRect();
    if (!from) {
      setReveal(next);
      return;
    }
    setHandoff({ from, reveal: next, reduced: prefersReducedMotion() });
  }

  const handleHandoffDone = useCallback(() => setHandoff(null), []);

  /** Premier radio de catégorie ; sans catégorie active, le lien vers le Profil (seul moyen de corriger). */
  function focusCategory() {
    const slot = sheetSlotRef.current;
    const target =
      slot?.querySelector<HTMLInputElement>('input[name="category"]') ??
      slot?.querySelector<HTMLAnchorElement>('a[href="/profil"]');
    target?.focus();
  }

  const handleRevealError = useCallback((message: string) => {
    busyRef.current = false;
    focusSubmitRef.current = true;
    setHandoff(null);
    setReveal(null);
    setSubmitError(message);
  }, []);

  // Retour d'un échec : le bouton était masqué quand le dialogue s'est ouvert, le dialogue ne lui
  // rend donc pas le focus. Cet effet passe après le démontage du dialogue (et de son retour de focus).
  useEffect(() => {
    if (reveal !== null || !focusSubmitRef.current) return;
    focusSubmitRef.current = false;
    sheetSlotRef.current?.querySelector<HTMLButtonElement>('button[type="submit"]')?.focus();
  }, [reveal]);

  const goToRoom = useCallback(
    (status: 'HAND' | 'DECK') => {
      router.push(status === 'HAND' ? '/exposition' : '/reserve');
    },
    [router]
  );

  const typeLabel = chosen ? TYPE_LABELS[chosen.element] : null;
  const typeKey = chosen ? chosen.element : null;
  const pv = pvForHours(parseHours(values.hoursRaw));
  const handing = handoff !== null && !busy;

  return (
    <div
      ref={rootRef}
      className={styles.root}
      data-compact={compact ? '' : undefined}
      data-opts={optionsOpen ? '' : undefined}
    >
      <div className={styles.cabinet} data-etabli-cabinet="" aria-hidden="true">
        <CabinetWall still className={styles.cabinetWall} />
      </div>

      {/* Monté et masqué pendant le reveal : un échec de génération rend toute la saisie. Pendant la
          passation, la salle reste peinte sous le mur qui la recouvre, mais inerte. */}
      <div className={styles.room} hidden={busy} inert={handing || undefined}>
        <header className={styles.head}>
          <h1 className={styles.title}>Atelier</h1>
          <p className={styles.subtitle}>Décris ton projet : le graveur en tirera ta carte.</p>
        </header>

        {/* Pendant le trajet, la plaque est portée par la passation : celle-ci s'efface dessous. */}
        <div className={styles.plateSlot} data-handoff-from={handing && !handoff.reduced ? '' : undefined}>
          <EtabliPlate
            title={values.title}
            onTitleChange={title => patch({ title })}
            titleError={titleError}
            typeLabel={typeLabel}
            typeKey={typeKey}
            rarity={values.rarity}
            pv={pv}
            family={values.family}
            register={values.register}
            compact={compact}
            onExpand={focusTitle}
            titleRef={titleRef}
            optionsOpen={optionsOpen}
          />
        </div>

        <div ref={sheetSlotRef} className={styles.sheetSlot} onPointerDownCapture={handleSheetPointerDown}>
          <EtabliSheet
            categories={categories}
            values={values}
            onChange={patch}
            optionsOpen={optionsOpen}
            onToggleOptions={() => setOptionsOpen(open => !open)}
            need={need}
            needAlert={needAlert}
            categoryError={categoryError}
            submitError={submitError}
            onSubmit={handleSubmit}
            busy={busy || handing}
            onFocusTitle={focusTitle}
            onInteract={handleInteract}
          />
        </div>
      </div>

      {handoff ? (
        <EtabliHandoff
          from={handoff.from}
          plate={
            <EtabliPlate
              still
              title={values.title}
              onTitleChange={noop}
              titleError={null}
              typeLabel={typeLabel}
              typeKey={typeKey}
              rarity={values.rarity}
              pv={pv}
              family={values.family}
              register={values.register}
              compact={false}
              onExpand={noop}
              titleRef={null}
            />
          }
          hint={handoff.reveal.hint}
          reducedMotion={handoff.reduced}
          onArrived={() => setReveal(handoff.reveal)}
          onDone={handleHandoffDone}
        />
      ) : null}

      {reveal ? (
        <RevealOverlay
          request={reveal.request}
          onComplete={goToRoom}
          onError={handleRevealError}
          onSkip={goToRoom}
          hint={reveal.hint ?? undefined}
          entrance="continuous"
        />
      ) : null}
    </div>
  );
}
