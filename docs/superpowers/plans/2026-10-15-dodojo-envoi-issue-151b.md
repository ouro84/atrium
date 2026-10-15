# Dodojo — envoi d'une quête ou d'une sous-étape depuis l'inspecteur (RG-25, issue #151, PR b/3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Depuis l'inspecteur d'une carte `HAND`, envoyer une quête (avec ses sous-étapes non cochées) ou une sous-étape vers Dodojo via son serveur MCP, tracer les ids créés, reprendre un envoi partiel, renvoyer après confirmation, et afficher le badge « Dans Dodojo » dans l'inspecteur et dans « Prochaines quêtes ».

**Architecture:** `lib/dodojo/mcp.ts` appelle `POST /api/mcp` (JSON-RPC sans état) avec l'access token de `getValidAccessToken` (PR a), rejoue une fois après un 401 avec un refresh forcé, et lit l'id de la tâche créée dans le **texte** renvoyé par `add_task`. `lib/dodojo/send.ts` (pur, importable côté client) calcule les titres, l'état « déjà envoyé » et le plan des tâches à créer. La Server Action `sendToDodojo` relit la quête en base (garde `HAND`, élément non coché), crée les tâches **une par une**, enregistre `dodojo_task_id`/`dodojo_sent_at` après chacune et s'arrête au premier échec. Le composant `DodojoSendMenu` (menu « ⋯ ») orchestre l'appel, la confirmation de renvoi et les toasts.

**Tech Stack:** Next.js 16 App Router (Server Components, Server Actions), React 19, TypeScript strict, Tailwind v4, Supabase (RLS), Vitest + Testing Library.

**Spec:** `docs/features/dodojo.md` (fait foi, RG-25 « Envoi ») · `SPECS_FONCTIONNELLES.md` RG-25 · ADR-09 · issue #151. Base livrée par la PR a (#179) : `lib/crypto.ts`, `lib/dodojo/oauth.ts`, `lib/dodojo/connection.ts` (`getValidAccessToken`, `getDodojoStatus`, `DodojoDb`), `lib/dodojo/shared.ts` (`DodojoStatus`, `DODOJO_MESSAGES`), colonnes `dodojo_task_id`/`dodojo_sent_at` déjà en base sur `quests` et `quest_steps`.

**Contrat MCP réel** (lu dans `../TODOGaming`, le 2026-10-15) :
- `POST /api/mcp`, `Authorization: Bearer <token>`, corps `{"jsonrpc":"2.0","id":…,"method":"tools/call","params":{"name":"add_task","arguments":{…}}}`. Réponse toujours en JSON (pas de SSE), sans session ; `initialize` n'est pas obligatoire.
- Token absent, invalide ou expiré → **401 corps vide**. Rate limit → 429 (60/min/IP, 120/min/utilisateur).
- Succès : `{"result":{"content":[{"type":"text","text":"…"}],"isError":false}}`. Erreur d'outil : `isError: true`, texte `<code> : <phrase>` (ex. `task_not_found : tâche introuvable`, `depth_limit : …`, `invalid_title : Le nom du monstre est trop long (140 caractères max).`). Méthode ou outil inconnu : `{"error":{"code":-32601,…}}` en HTTP 200.
- `add_task` : `title` (requis, ≤ 140 en `.length` JS, trimé), `parent_id` (tâche de premier niveau, pas de sous-sous-tâche ; **mutuellement exclusif avec `day`** — ne jamais envoyer `day`). Le jour par défaut est « aujourd'hui » dans le fuseau de l'utilisateur Dodojo.
- Texte de succès : `Tache ajoutee (id <uuid>) pour le <AAAA-MM-JJ>. Boss a <n>/<m> HP.` (tâche, sans accents) ; `Sous-tâche ajoutée (id <uuid>).` (sous-tâche, accentué).

**Décisions prises avant le plan (à valider en relisant ce plan) :**
- **Titre** : tâche de premier niveau (quête, sous-étape envoyée seule, quête parente) = `<libellé> · <projet>`, projet = `projectLabel(card)` (`lib/next-quests.ts` : `origin_title` puis `name_base`, 40 graphèmes avec « … »). **Sous-tâche = libellé seul** : elle s'affiche sous sa tâche parente, qui porte déjà le projet. Total ≤ 140 unités UTF-16 (`.length`, comme Dodojo) ; seule la partie libellé est tronquée, par graphème, avec « … ».
- **« Envoyer » reprend ce qui manque, « Renvoyer » recrée tout.** Un élément est « envoyé » s'il a un `dodojo_task_id` ; une quête à sous-étapes l'est si la quête **et** toutes ses sous-étapes non cochées en ont un. Sinon l'entrée reste « Envoyer vers Dodojo » et n'envoie que le manquant (reprise d'un envoi partiel, ou nouvelle sous-étape ajoutée après coup, rattachée à la tâche parente existante). « Renvoyer vers Dodojo » (après confirmation) recrée la tâche et toutes les sous-tâches non cochées, et remplace les ids.
- **Textes ajoutés** (absents de la fiche) : « Envoi vers Dodojo impossible — réessaie plus tard. » (échec sans aucune tâche créée), « Dodojo n'est pas connecté. », « Cet élément est déjà coché. », « Déjà envoyé dans Dodojo. », bouton de confirmation « Renvoyer », action de toast « Réessayer » (envoi partiel) et « Ouvrir le profil » (connexion expirée). Date de « Déjà envoyé le {date} » : `15 octobre 2026`, fuseau Europe/Paris.
- **Connexion « à reconnecter »** : l'entrée « Envoyer vers Dodojo » reste visible ; au clic, toast « Connexion Dodojo expirée — reconnecte-la dans ton profil. » avec l'action « Ouvrir le profil » (`/profil`), sans appel serveur.
- **Un échec d'écriture en base après création d'une tâche** arrête l'envoi comme un échec Dodojo : la tâche existe dans Dodojo sans id enregistré (doublon possible à la relance, accepté, loggé).
- **L'envoi n'est pas une activité RG-22** : `last_activity_at` n'est pas touché (la fiche liste coche, édition, photo, synchro, exposition).
- **`/exposition` ne casse jamais à cause de Dodojo** : une erreur de lecture du statut Dodojo est loggée et traitée comme « absent » (menu masqué) — exception assumée à la règle « toujours throw » des Server Components, puisqu'aucun état vide trompeur n'en résulte.
- **Pas d'e2e d'envoi** : l'envoi réel exige une connexion OAuth Dodojo (session navigateur), impossible en CI (même décision qu'en PR a). Tests unitaires et de contrat ; recette manuelle sur la preview.

## Global Constraints

- Branche `feat/dodojo-send-151`, jamais de commit sur `main`, jamais de merge avant CI verte.
- Commits `type: description` (anglais), terminés par une ligne `Co-Authored-By:` nommant le modèle auteur.
- TypeScript strict, aucun `any`. Jamais de `try/catch` vide : toute erreur capturée est loggée ou affichée.
- **Aucun token dans un log, une réponse ou une prop.** Logger des statuts HTTP, codes JSON-RPC et messages d'`Error` ; un texte d'erreur d'outil Dodojo est tronqué à 200 caractères.
- Toute fonction exportée d'un module `'use server'` est un endpoint public : seul `sendToDodojo` est exporté de `lib/dodojo-send-actions.ts` (plus des **types**, effacés à la compilation).
- Les Client Components n'importent que des modules Dodojo purs : `lib/dodojo/shared.ts`, `lib/dodojo/send.ts`, et la Server Action `lib/dodojo-send-actions.ts`. Jamais `connection.ts`, `oauth.ts`, `mcp.ts`, `lib/crypto.ts`.
- Garde serveur (RG-25) : carte `HAND` et élément **non coché**, relus en base ; ids validés comme UUID avant toute requête.
- Valeurs exactes : titre ≤ **140** (`.length`), projet ≤ **40** graphèmes (`projectLabel`), séparateur ` · ` (espace, U+00B7, espace).
- Textes UI exacts : « Envoyer vers Dodojo » · « Renvoyer vers Dodojo » · « Envoyé dans Dodojo » + action « Ouvrir Dodojo » · « Envoi partiel ({n}/{m}) — réessayer » + action « Réessayer » · dialogue **« Renvoyer vers Dodojo ? »** / « Déjà envoyé le {date}. Un nouvel envoi crée un doublon, que Dodojo ne permet pas de supprimer. » / boutons « Renvoyer » · « Annuler » · « Connexion Dodojo expirée — reconnecte-la dans ton profil. » + action « Ouvrir le profil » · badge « Dans Dodojo ».
- Mobile-first Tailwind, cibles tactiles ≥ 44 px (`h-11 w-11` / `min-h-11`).
- Tests de composants : `userEvent` sans fake timers ; avec fake timers, `fireEvent`.

## Review Focus

1. **Double clic sur « Envoyer »** pendant un envoi en cours : aucune seconde série de tâches (doublons définitifs côté Dodojo). Test Task 4 « bouton ⋯ désactivé pendant l'envoi ».
2. **Reprise après un envoi partiel** : seules les tâches manquantes partent, les sous-tâches se rattachent à la tâche parente déjà créée. Tests Task 2 (`buildSendPlan` reprise) et Task 3 (action reprise).
3. **Élément coché ou carte remisée dans un autre onglet** entre l'affichage et le clic : refus serveur, aucune tâche créée. Tests Task 3 « coché → refus » et « hors HAND → refus ».
4. **Libellé long ou avec emoji** : titre ≤ 140 en `.length`, aucun graphème coupé. Tests Task 2.
5. **Access token expiré au moment de l'envoi** (1 h de vie) : un 401 Dodojo déclenche un refresh forcé puis un seul rejeu, sans « à reconnecter » à tort. Test Task 1.

---

### Task 1: Branche, types et client MCP (`lib/dodojo/mcp.ts`)

**Files:**
- Modify: `types/index.ts` (champs Dodojo de `Quest` et `QuestStep`)
- Create: `lib/dodojo/mcp.ts`
- Test: `lib/dodojo/mcp.test.ts`

**Interfaces:**
- Consumes (PR a) : `getValidAccessToken(db: DodojoDb, userId: string, opts?: { forceRefresh?: boolean; now?: Date }): Promise<{ ok: true; accessToken: string } | { ok: false; reason: 'absent' | 'reconnect' | 'unavailable' }>` et `type DodojoDb` (`lib/dodojo/connection.ts`) ; `dodojoBaseUrl(): string` (`lib/dodojo/oauth.ts`).
- Produces :
  - `Quest.dodojo_task_id?: string | null`, `Quest.dodojo_sent_at?: string | null`, idem sur `QuestStep`
  - `type ToolFailure = 'absent' | 'reconnect' | 'unavailable' | 'tool_error'`
  - `callDodojoTool(db: DodojoDb, userId: string, name: string, args: Record<string, unknown>): Promise<{ ok: true; text: string } | { ok: false; reason: ToolFailure }>` (ne lève jamais)
  - `parseCreatedTaskId(text: string): string | null`
  - `addTask(db: DodojoDb, userId: string, p: { title: string; parentId?: string }): Promise<{ ok: true; taskId: string } | { ok: false; reason: ToolFailure }>` (ne lève jamais)

- [ ] **Step 1: Créer la branche**

```bash
git checkout main && git pull && git checkout -b feat/dodojo-send-151
```

- [ ] **Step 2: Étendre les types**

Dans `types/index.ts`, ajouter à la fin de `interface Quest` et de `interface QuestStep` :

```ts
  /** RG-25 : id de la tâche Dodojo créée par le dernier envoi (null = jamais envoyé). */
  dodojo_task_id?: string | null;
  /** RG-25 : date du dernier envoi vers Dodojo. */
  dodojo_sent_at?: string | null;
```

- [ ] **Step 3: Écrire les tests**

Créer `lib/dodojo/mcp.test.ts` :

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

vi.mock('@/lib/dodojo/connection', () => ({ getValidAccessToken: vi.fn() }));

import { getValidAccessToken } from '@/lib/dodojo/connection';
import { addTask, callDodojoTool, parseCreatedTaskId } from './mcp';

// Sorties réelles de Dodojo (lib/mcp-protocol.ts et lib/mcp-tools.ts de ../TODOGaming).
const TASK_ID = '3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b';
const SUBTASK_ID = '7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f';
const ADD_TASK_TEXT = `Tache ajoutee (id ${TASK_ID}) pour le 2026-10-15. Boss a 20/40 HP.`;
const ADD_SUBTASK_TEXT = `Sous-tâche ajoutée (id ${SUBTASK_ID}).`;

const db = {} as SupabaseClient;
const tokenMock = vi.mocked(getValidAccessToken);
const fetchMock = vi.fn();

function rpcResult(text: string, isError = false): Response {
  return new Response(
    JSON.stringify({ jsonrpc: '2.0', id: 'x', result: { content: [{ type: 'text', text }], isError } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

beforeEach(() => {
  tokenMock.mockReset();
  tokenMock.mockResolvedValue({ ok: true, accessToken: 'access-1' });
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  delete process.env.DODOJO_BASE_URL;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('parseCreatedTaskId (contrat : texte de add_task)', () => {
  it('lit l’id d’une tâche et d’une sous-tâche', () => {
    expect(parseCreatedTaskId(ADD_TASK_TEXT)).toBe(TASK_ID);
    expect(parseCreatedTaskId(ADD_SUBTASK_TEXT)).toBe(SUBTASK_ID);
  });
  it('texte sans id → null', () => {
    expect(parseCreatedTaskId('invalid_title : Le nom du monstre est trop long (140 caractères max).')).toBeNull();
  });
});

describe('addTask', () => {
  it('tâche de premier niveau : tools/call add_task avec title seul, Bearer, sans day', async () => {
    fetchMock.mockResolvedValue(rpcResult(ADD_TASK_TEXT));
    await expect(addTask(db, 'user-1', { title: 'Poser le carrelage · Salle de bain' })).resolves.toEqual({
      ok: true,
      taskId: TASK_ID,
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://dodojo.vercel.app/api/mcp');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer access-1');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ jsonrpc: '2.0', method: 'tools/call' });
    expect(body.params).toEqual({ name: 'add_task', arguments: { title: 'Poser le carrelage · Salle de bain' } });
    expect(tokenMock).toHaveBeenCalledWith(db, 'user-1', { forceRefresh: false });
  });

  it('sous-tâche : parent_id transmis', async () => {
    fetchMock.mockResolvedValue(rpcResult(ADD_SUBTASK_TEXT));
    await expect(addTask(db, 'user-1', { title: 'Acheter la colle', parentId: TASK_ID })).resolves.toEqual({
      ok: true,
      taskId: SUBTASK_ID,
    });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).params.arguments).toEqual({
      title: 'Acheter la colle',
      parent_id: TASK_ID,
    });
  });

  it('réponse sans id lisible → tool_error', async () => {
    fetchMock.mockResolvedValue(rpcResult('Tache ajoutee pour le 2026-10-15.'));
    await expect(addTask(db, 'user-1', { title: 'x' })).resolves.toEqual({ ok: false, reason: 'tool_error' });
  });
});

describe('callDodojoTool', () => {
  it('connexion absente ou à reconnecter → raison propagée, aucun appel HTTP', async () => {
    tokenMock.mockResolvedValue({ ok: false, reason: 'reconnect' });
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'reconnect',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('401 → refresh forcé puis un seul rejeu avec le nouveau token', async () => {
    tokenMock
      .mockResolvedValueOnce({ ok: true, accessToken: 'access-1' })
      .mockResolvedValueOnce({ ok: true, accessToken: 'access-2' });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 })).mockResolvedValueOnce(rpcResult(ADD_TASK_TEXT));
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: true,
      text: ADD_TASK_TEXT,
    });
    expect(tokenMock).toHaveBeenNthCalledWith(2, db, 'user-1', { forceRefresh: true });
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer access-2');
  });

  it('401 deux fois → unavailable, pas de troisième appel', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }));
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('refresh forcé qui échoue après un 401 → raison du refresh', async () => {
    tokenMock
      .mockResolvedValueOnce({ ok: true, accessToken: 'access-1' })
      .mockResolvedValueOnce({ ok: false, reason: 'reconnect' });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'reconnect',
    });
  });

  it('outil en erreur (isError) → tool_error', async () => {
    fetchMock.mockResolvedValue(rpcResult('task_not_found : tâche introuvable', true));
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'tool_error',
    });
  });

  it('erreur JSON-RPC (-32601) → tool_error', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ jsonrpc: '2.0', id: 'x', error: { code: -32601, message: 'Tool inconnu : add_task' } }), {
        status: 200,
      })
    );
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'tool_error',
    });
  });

  it.each([
    ['429', () => new Response(JSON.stringify({ error: 'rate_limited' }), { status: 429 })],
    ['500', () => new Response('oops', { status: 500 })],
    ['200 non JSON', () => new Response('<html>', { status: 200 })],
  ])('%s → unavailable', async (_label, make) => {
    fetchMock.mockResolvedValue(make());
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });

  it('réseau en échec → unavailable, sans lever', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });

  it('ne logge jamais le token', async () => {
    fetchMock.mockResolvedValue(new Response('oops', { status: 500 }));
    await callDodojoTool(db, 'user-1', 'add_task', { title: 'x' });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('access-1');
  });
});
```

- [ ] **Step 4: Lancer (échec attendu)**

Run: `npx vitest run lib/dodojo/mcp.test.ts`
Expected : FAIL, `Failed to resolve import "./mcp"`.

- [ ] **Step 5: Implémenter**

Créer `lib/dodojo/mcp.ts` :

```ts
// lib/dodojo/mcp.ts
// Client MCP de Dodojo (RG-25, ADR-09) : POST /api/mcp, JSON-RPC 2.0 sans
// état (ni SSE, ni session, initialize facultatif — contrat lu dans
// ../TODOGaming le 2026-10-15). Les outils répondent en TEXTE : l'id d'une
// tâche créée se lit dans la phrase renvoyée par add_task.
// Module ORDINAIRE, serveur uniquement : jamais 'use server', jamais importé
// par un Client Component. Ne jamais logger un token.

import { randomUUID } from 'node:crypto';
import { dodojoBaseUrl } from '@/lib/dodojo/oauth';
import { getValidAccessToken, type DodojoDb } from '@/lib/dodojo/connection';

const HTTP_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 2;
// « Tache ajoutee (id <uuid>) … » / « Sous-tâche ajoutée (id <uuid>). »
const CREATED_TASK_ID_RE = /\(id ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\)/i;

export type ToolFailure = 'absent' | 'reconnect' | 'unavailable' | 'tool_error';
export type ToolCallResult = { ok: true; text: string } | { ok: false; reason: ToolFailure };

function isTextPart(part: unknown): part is { type: 'text'; text: string } {
  if (part === null || typeof part !== 'object') return false;
  const { type, text } = part as { type?: unknown; text?: unknown };
  return type === 'text' && typeof text === 'string';
}

function readToolResult(body: unknown, name: string): ToolCallResult {
  if (body === null || typeof body !== 'object') {
    console.error('[dodojo/mcp] réponse illisible', name);
    return { ok: false, reason: 'unavailable' };
  }
  const { error, result } = body as {
    error?: { code?: unknown; message?: unknown };
    result?: { content?: unknown; isError?: unknown };
  };
  if (error) {
    console.error('[dodojo/mcp] erreur JSON-RPC', name, error.code, error.message);
    return { ok: false, reason: 'tool_error' };
  }
  const parts = Array.isArray(result?.content) ? result.content : [];
  const text = parts.filter(isTextPart).map(part => part.text).join('\n');
  if (result?.isError === true) {
    console.error('[dodojo/mcp] outil en erreur', name, text.slice(0, 200));
    return { ok: false, reason: 'tool_error' };
  }
  return { ok: true, text };
}

// Un 401 (token expiré ou révoqué) déclenche un refresh forcé puis UN seul rejeu.
export async function callDodojoTool(
  db: DodojoDb,
  userId: string,
  name: string,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const token = await getValidAccessToken(db, userId, { forceRefresh: attempt > 0 });
    if (!token.ok) return { ok: false, reason: token.reason };

    let res: Response;
    try {
      res = await fetch(`${dodojoBaseUrl()}/api/mcp`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token.accessToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: randomUUID(), method: 'tools/call', params: { name, arguments: args } }),
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      });
    } catch (error) {
      console.error('[dodojo/mcp] appel impossible (réseau)', name, error instanceof Error ? error.message : error);
      return { ok: false, reason: 'unavailable' };
    }

    if (res.status === 401) continue;
    if (!res.ok) {
      console.error('[dodojo/mcp] HTTP', res.status, name);
      return { ok: false, reason: 'unavailable' };
    }
    let body: unknown;
    try {
      body = await res.json();
    } catch (error) {
      console.error('[dodojo/mcp] réponse non JSON', name, error instanceof Error ? error.message : error);
      return { ok: false, reason: 'unavailable' };
    }
    return readToolResult(body, name);
  }
  console.error('[dodojo/mcp] token refusé même après refresh', name);
  return { ok: false, reason: 'unavailable' };
}

export function parseCreatedTaskId(text: string): string | null {
  return CREATED_TASK_ID_RE.exec(text)?.[1] ?? null;
}

// Jamais de `day` : Dodojo le refuse avec parent_id, et le défaut (aujourd'hui) convient (RG-25).
export async function addTask(
  db: DodojoDb,
  userId: string,
  p: { title: string; parentId?: string }
): Promise<{ ok: true; taskId: string } | { ok: false; reason: ToolFailure }> {
  const args = p.parentId ? { title: p.title, parent_id: p.parentId } : { title: p.title };
  const result = await callDodojoTool(db, userId, 'add_task', args);
  if (!result.ok) return result;
  const taskId = parseCreatedTaskId(result.text);
  if (!taskId) {
    console.error('[dodojo/mcp] id de tâche introuvable dans la réponse de add_task');
    return { ok: false, reason: 'tool_error' };
  }
  return { ok: true, taskId };
}
```

- [ ] **Step 6: Lancer les tests, tsc et lint**

Run: `npx vitest run lib/dodojo/mcp.test.ts && npx tsc --noEmit && npx eslint lib/dodojo types`
Expected : PASS, aucune erreur.

- [ ] **Step 7: Commit**

```bash
git add types/index.ts lib/dodojo/mcp.ts lib/dodojo/mcp.test.ts
git commit -m "feat: add Dodojo MCP client with add_task

Co-Authored-By: <modèle auteur>"
```

---

### Task 2: Logique pure de l'envoi (`lib/dodojo/send.ts`) et textes

**Files:**
- Create: `lib/dodojo/send.ts`
- Test: `lib/dodojo/send.test.ts`
- Modify: `lib/dodojo/shared.ts` (textes d'envoi)

**Interfaces:**
- Consumes: `projectLabel(card: Pick<Card, 'origin_title' | 'name_base'>): string` et `type NextAction` (`lib/next-quests.ts`) ; types `Card`, `Quest`, `QuestStep` (Task 1).
- Produces (`lib/dodojo/send.ts`, pur, importable côté client) :
  - `DODOJO_TITLE_MAX = 140`
  - `truncateToLength(text: string, max: number): string`
  - `taskTitle(label: string, project: string | null): string`
  - `type SendTarget = { kind: 'quest'; questId: string } | { kind: 'step'; questId: string; stepId: string }`
  - `type SendMode = 'send' | 'resend'`
  - `type PlannedTask = { table: 'quests' | 'quest_steps'; id: string; title: string; underQuest: boolean }`
  - `type SendPlan = { ok: true; tasks: PlannedTask[] } | { ok: false; reason: 'completed' | 'alreadySent' | 'notFound' }`
  - `isSent(quest: Quest, target: SendTarget): boolean`
  - `buildSendPlan(card: Pick<Card, 'origin_title' | 'name_base'>, quest: Quest, target: SendTarget, mode: SendMode): SendPlan`
  - `nextActionInDodojo(quests: Quest[], action: NextAction): boolean`
  - `formatSentDate(iso: string): string`
- Produces (`lib/dodojo/shared.ts`) : nouvelles clés de `DODOJO_MESSAGES` : `send`, `resend`, `sent`, `openDodojo`, `openProfile`, `retry`, `partial(n, m)`, `sendFailed`, `notConnected`, `completed`, `alreadySent`, `resendTitle`, `resendBody(date)`, `resendConfirm`, `inDodojo`.

- [ ] **Step 1: Ajouter les textes dans `lib/dodojo/shared.ts`**

Ajouter ces clés à l'objet `DODOJO_MESSAGES` (après `dbError`) :

```ts
  send: 'Envoyer vers Dodojo',
  resend: 'Renvoyer vers Dodojo',
  sent: 'Envoyé dans Dodojo',
  openDodojo: 'Ouvrir Dodojo',
  openProfile: 'Ouvrir le profil',
  retry: 'Réessayer',
  partial: (sent: number, total: number) => `Envoi partiel (${sent}/${total}) — réessayer`,
  sendFailed: 'Envoi vers Dodojo impossible — réessaie plus tard.',
  notConnected: "Dodojo n'est pas connecté.",
  completed: 'Cet élément est déjà coché.',
  alreadySent: 'Déjà envoyé dans Dodojo.',
  resendTitle: 'Renvoyer vers Dodojo ?',
  resendBody: (date: string) =>
    `Déjà envoyé le ${date}. Un nouvel envoi crée un doublon, que Dodojo ne permet pas de supprimer.`,
  resendConfirm: 'Renvoyer',
  inDodojo: 'Dans Dodojo',
```

- [ ] **Step 2: Écrire les tests**

Créer `lib/dodojo/send.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import {
  buildSendPlan, formatSentDate, isSent, nextActionInDodojo, taskTitle, truncateToLength, DODOJO_TITLE_MAX,
} from './send';
import type { Quest, QuestStep } from '@/types';

const CARD = { origin_title: 'Rénover la salle de bain', name_base: 'Aquaflamme' };

function step(o: Partial<QuestStep> & Pick<QuestStep, 'id' | 'sequence_order' | 'label'>): QuestStep {
  return { quest_id: 'q1', is_completed: false, dodojo_task_id: null, dodojo_sent_at: null, ...o };
}

function quest(o: Partial<Quest> = {}): Quest {
  return {
    id: 'q1', card_id: 'c1', title: 'Poser le carrelage', instruction_details: '', sequence_order: 1,
    is_completed: false, dodojo_task_id: null, dodojo_sent_at: null, steps: [], ...o,
  };
}

describe('taskTitle', () => {
  it('premier niveau : « libellé · projet »', () => {
    expect(taskTitle('Poser le carrelage', 'Rénover la salle de bain')).toBe('Poser le carrelage · Rénover la salle de bain');
  });
  it('sous-tâche : libellé seul', () => {
    expect(taskTitle('  Acheter la colle  ', null)).toBe('Acheter la colle');
  });
  it('trop long : seule la partie libellé est tronquée, total ≤ 140', () => {
    const title = taskTitle('a'.repeat(200), 'Projet');
    expect(title.length).toBeLessThanOrEqual(DODOJO_TITLE_MAX);
    expect(title.endsWith('… · Projet')).toBe(true);
  });
  it('emoji : jamais de graphème coupé, total ≤ 140 en .length', () => {
    const title = taskTitle('👨‍👩‍👧'.repeat(30), 'Projet');
    expect(title.length).toBeLessThanOrEqual(DODOJO_TITLE_MAX);
    expect(title.replace('… · Projet', '').replaceAll('👨‍👩‍👧', '')).toBe('');
  });
});

describe('truncateToLength', () => {
  it('texte court inchangé', () => {
    expect(truncateToLength('abc', 10)).toBe('abc');
  });
  it('coupe avec « … » sans dépasser', () => {
    expect(truncateToLength('abcdefghij', 5)).toBe('abcd…');
  });
});

describe('isSent', () => {
  it('quête sans sous-étape : id présent', () => {
    expect(isSent(quest(), { kind: 'quest', questId: 'q1' })).toBe(false);
    expect(isSent(quest({ dodojo_task_id: 't1' }), { kind: 'quest', questId: 'q1' })).toBe(true);
  });
  it('quête à sous-étapes : quête ET sous-étapes non cochées envoyées', () => {
    const steps = [
      step({ id: 's1', sequence_order: 1, label: 'A', dodojo_task_id: 't-s1' }),
      step({ id: 's2', sequence_order: 2, label: 'B', is_completed: true }),
      step({ id: 's3', sequence_order: 3, label: 'C' }),
    ];
    expect(isSent(quest({ dodojo_task_id: 't1', steps }), { kind: 'quest', questId: 'q1' })).toBe(false);
    steps[2] = { ...steps[2], dodojo_task_id: 't-s3' };
    expect(isSent(quest({ dodojo_task_id: 't1', steps }), { kind: 'quest', questId: 'q1' })).toBe(true);
  });
  it('sous-étape : son propre id', () => {
    const steps = [step({ id: 's1', sequence_order: 1, label: 'A', dodojo_task_id: 't-s1' })];
    expect(isSent(quest({ steps }), { kind: 'step', questId: 'q1', stepId: 's1' })).toBe(true);
  });
});

describe('buildSendPlan', () => {
  it('quête sans sous-étape → une tâche titrée avec le projet', () => {
    expect(buildSendPlan(CARD, quest(), { kind: 'quest', questId: 'q1' }, 'send')).toEqual({
      ok: true,
      tasks: [{ table: 'quests', id: 'q1', title: 'Poser le carrelage · Rénover la salle de bain', underQuest: false }],
    });
  });

  it('quête à sous-étapes → tâche + sous-tâches non cochées, dans l’ordre, libellé seul', () => {
    const steps = [
      step({ id: 's2', sequence_order: 2, label: 'Coller' }),
      step({ id: 's1', sequence_order: 1, label: 'Acheter la colle' }),
      step({ id: 's3', sequence_order: 3, label: 'Jointer', is_completed: true }),
    ];
    expect(buildSendPlan(CARD, quest({ steps }), { kind: 'quest', questId: 'q1' }, 'send')).toEqual({
      ok: true,
      tasks: [
        { table: 'quests', id: 'q1', title: 'Poser le carrelage · Rénover la salle de bain', underQuest: false },
        { table: 'quest_steps', id: 's1', title: 'Acheter la colle', underQuest: true },
        { table: 'quest_steps', id: 's2', title: 'Coller', underQuest: true },
      ],
    });
  });

  it('reprise d’un envoi partiel : seulement ce qui manque', () => {
    const steps = [
      step({ id: 's1', sequence_order: 1, label: 'Acheter la colle', dodojo_task_id: 't-s1' }),
      step({ id: 's2', sequence_order: 2, label: 'Coller' }),
    ];
    expect(buildSendPlan(CARD, quest({ dodojo_task_id: 't1', steps }), { kind: 'quest', questId: 'q1' }, 'send')).toEqual({
      ok: true,
      tasks: [{ table: 'quest_steps', id: 's2', title: 'Coller', underQuest: true }],
    });
  });

  it('renvoi : tout est recréé', () => {
    const steps = [step({ id: 's1', sequence_order: 1, label: 'Acheter la colle', dodojo_task_id: 't-s1' })];
    const plan = buildSendPlan(CARD, quest({ dodojo_task_id: 't1', steps }), { kind: 'quest', questId: 'q1' }, 'resend');
    expect(plan.ok && plan.tasks.map(t => t.id)).toEqual(['q1', 's1']);
  });

  it('tout déjà envoyé en mode send → alreadySent', () => {
    expect(buildSendPlan(CARD, quest({ dodojo_task_id: 't1' }), { kind: 'quest', questId: 'q1' }, 'send')).toEqual({
      ok: false,
      reason: 'alreadySent',
    });
  });

  it('sous-étape seule → une tâche de premier niveau avec le projet', () => {
    const steps = [step({ id: 's1', sequence_order: 1, label: 'Acheter la colle' })];
    expect(buildSendPlan(CARD, quest({ steps }), { kind: 'step', questId: 'q1', stepId: 's1' }, 'send')).toEqual({
      ok: true,
      tasks: [{ table: 'quest_steps', id: 's1', title: 'Acheter la colle · Rénover la salle de bain', underQuest: false }],
    });
  });

  it('élément coché → completed', () => {
    const steps = [step({ id: 's1', sequence_order: 1, label: 'A', is_completed: true })];
    expect(buildSendPlan(CARD, quest({ is_completed: true }), { kind: 'quest', questId: 'q1' }, 'send')).toEqual({
      ok: false,
      reason: 'completed',
    });
    expect(buildSendPlan(CARD, quest({ steps }), { kind: 'step', questId: 'q1', stepId: 's1' }, 'send')).toEqual({
      ok: false,
      reason: 'completed',
    });
  });

  it('sous-étape inconnue → notFound', () => {
    expect(buildSendPlan(CARD, quest(), { kind: 'step', questId: 'q1', stepId: 'nope' }, 'send')).toEqual({
      ok: false,
      reason: 'notFound',
    });
  });

  it('projet absent : repli sur name_base', () => {
    const plan = buildSendPlan({ origin_title: null, name_base: 'Aquaflamme' }, quest(), { kind: 'quest', questId: 'q1' }, 'send');
    expect(plan.ok && plan.tasks[0].title).toBe('Poser le carrelage · Aquaflamme');
  });
});

describe('nextActionInDodojo', () => {
  const steps = [step({ id: 's1', sequence_order: 1, label: 'A', dodojo_task_id: 't-s1' })];
  const quests = [quest({ steps }), quest({ id: 'q2', title: 'Peindre', dodojo_task_id: 't2' })];
  it('lit l’id de la sous-étape ou de la quête de la prochaine action', () => {
    expect(nextActionInDodojo(quests, { kind: 'step', questId: 'q1', stepId: 's1', label: 'A', questTitle: 'Poser le carrelage' })).toBe(true);
    expect(nextActionInDodojo(quests, { kind: 'quest', questId: 'q2', label: 'Peindre' })).toBe(true);
    expect(nextActionInDodojo([quest()], { kind: 'quest', questId: 'q1', label: 'x' })).toBe(false);
  });
});

describe('formatSentDate', () => {
  it('date longue en français, fuseau Europe/Paris', () => {
    expect(formatSentDate('2026-10-15T22:30:00.000Z')).toBe('16 octobre 2026');
  });
});
```

- [ ] **Step 3: Lancer (échec attendu)**

Run: `npx vitest run lib/dodojo/send.test.ts`
Expected : FAIL, `Failed to resolve import "./send"`.

- [ ] **Step 4: Implémenter**

Créer `lib/dodojo/send.ts` :

```ts
// lib/dodojo/send.ts
// Envoi vers Dodojo (RG-25) : logique pure — titres, état « déjà envoyé »,
// plan des tâches à créer. Importable côté client : aucun import serveur.

import { projectLabel, type NextAction } from '@/lib/next-quests';
import type { Card, Quest, QuestStep } from '@/types';

// Limite de Dodojo, comptée en unités UTF-16 (`.length` JS) comme côté Dodojo.
export const DODOJO_TITLE_MAX = 140;
const SEPARATOR = ' · ';
const graphemes = new Intl.Segmenter('fr', { granularity: 'grapheme' });
const sentDateFormat = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Paris',
});

export type SendTarget = { kind: 'quest'; questId: string } | { kind: 'step'; questId: string; stepId: string };
export type SendMode = 'send' | 'resend';
/** underQuest : sous-tâche rattachée à la tâche Dodojo de la quête. */
export type PlannedTask = { table: 'quests' | 'quest_steps'; id: string; title: string; underQuest: boolean };
export type SendPlan = { ok: true; tasks: PlannedTask[] } | { ok: false; reason: 'completed' | 'alreadySent' | 'notFound' };

function byOrder(a: QuestStep, b: QuestStep): number {
  return a.sequence_order - b.sequence_order;
}

// Coupe par graphème (jamais au milieu d'un emoji composé) jusqu'à tenir en
// `max` unités UTF-16, « … » compris.
export function truncateToLength(text: string, max: number): string {
  if (text.length <= max) return text;
  let out = '';
  for (const { segment } of graphemes.segment(text)) {
    if (out.length + segment.length + 1 > max) break;
    out += segment;
  }
  return `${out.trimEnd()}…`;
}

// Premier niveau : « <libellé> · <projet> ». Sous-tâche (project = null) :
// libellé seul, sa tâche parente porte déjà le projet.
export function taskTitle(label: string, project: string | null): string {
  const task = label.trim();
  if (project === null) return truncateToLength(task, DODOJO_TITLE_MAX);
  const suffix = `${SEPARATOR}${project}`;
  return `${truncateToLength(task, DODOJO_TITLE_MAX - suffix.length)}${suffix}`;
}

function openSteps(quest: Quest): QuestStep[] {
  return [...(quest.steps ?? [])].sort(byOrder).filter(s => !s.is_completed);
}

// Envoyé = id présent ; une quête à sous-étapes l'est si elle ET toutes ses
// sous-étapes non cochées le sont. Sinon « Envoyer » reprend ce qui manque.
export function isSent(quest: Quest, target: SendTarget): boolean {
  if (target.kind === 'step') {
    return Boolean((quest.steps ?? []).find(s => s.id === target.stepId)?.dodojo_task_id);
  }
  return Boolean(quest.dodojo_task_id) && openSteps(quest).every(s => Boolean(s.dodojo_task_id));
}

export function buildSendPlan(
  card: Pick<Card, 'origin_title' | 'name_base'>,
  quest: Quest,
  target: SendTarget,
  mode: SendMode
): SendPlan {
  const project = projectLabel(card);
  const resend = mode === 'resend';

  if (target.kind === 'step') {
    const step = (quest.steps ?? []).find(s => s.id === target.stepId);
    if (!step) return { ok: false, reason: 'notFound' };
    if (step.is_completed) return { ok: false, reason: 'completed' };
    if (!resend && step.dodojo_task_id) return { ok: false, reason: 'alreadySent' };
    return { ok: true, tasks: [{ table: 'quest_steps', id: step.id, title: taskTitle(step.label, project), underQuest: false }] };
  }

  const steps = quest.steps ?? [];
  const done = steps.length > 0 ? steps.every(s => s.is_completed) : quest.is_completed;
  if (done) return { ok: false, reason: 'completed' };

  const tasks: PlannedTask[] = [];
  if (resend || !quest.dodojo_task_id) {
    tasks.push({ table: 'quests', id: quest.id, title: taskTitle(quest.title, project), underQuest: false });
  }
  for (const step of openSteps(quest)) {
    if (resend || !step.dodojo_task_id) {
      tasks.push({ table: 'quest_steps', id: step.id, title: taskTitle(step.label, null), underQuest: true });
    }
  }
  if (tasks.length === 0) return { ok: false, reason: 'alreadySent' };
  return { ok: true, tasks };
}

// Badge « Dans Dodojo » du bandeau « Prochaines quêtes » (RG-21/RG-25).
export function nextActionInDodojo(quests: Quest[], action: NextAction): boolean {
  const quest = quests.find(q => q.id === action.questId);
  if (!quest) return false;
  if (action.kind === 'quest') return Boolean(quest.dodojo_task_id);
  return Boolean((quest.steps ?? []).find(s => s.id === action.stepId)?.dodojo_task_id);
}

export function formatSentDate(iso: string): string {
  return sentDateFormat.format(new Date(iso));
}
```

- [ ] **Step 5: Lancer les tests, tsc et lint**

Run: `npx vitest run lib/dodojo/send.test.ts && npx tsc --noEmit && npx eslint lib/dodojo`
Expected : PASS. Si `formatSentDate` rend une autre forme sous l'ICU de Node (ex. espace insécable), afficher la valeur et adapter l'assertion à la forme exacte produite, sans changer le format demandé (jour numérique, mois en toutes lettres, année).

- [ ] **Step 6: Commit**

```bash
git add lib/dodojo/send.ts lib/dodojo/send.test.ts lib/dodojo/shared.ts
git commit -m "feat: plan Dodojo sends with titles and resume rules

Co-Authored-By: <modèle auteur>"
```

---

### Task 3: Server Action `sendToDodojo`

**Files:**
- Create: `lib/dodojo-send-actions.ts`
- Test: `lib/dodojo-send-actions.test.ts`

**Interfaces:**
- Consumes: `addTask`, `type ToolFailure` (Task 1) ; `buildSendPlan`, `type SendTarget`, `type SendMode` (Task 2) ; `DODOJO_MESSAGES` (Task 2) ; `getUserOrError` (`lib/auth-user.ts`) ; `EDIT_MESSAGES.notInHand` (`lib/quest-edit.ts`, « Cette carte n'est plus dans l'Exposition. »).
- Produces:
  - `type SendResult = { ok: true; sent: number } | { ok: false; sent: number; total: number; error: string }`
  - `sendToDodojo(cardId: string, target: SendTarget, mode: SendMode): Promise<SendResult>` (Server Action)

Ordre des requêtes Supabase (mock FIFO) : 1) lecture de la quête avec carte et sous-étapes (`.single()`) ; puis, pour chaque tâche créée, 1 `update(…, { count: 'exact' })`. `addTask` est moqué (pas une réponse Supabase).

- [ ] **Step 1: Écrire les tests**

Créer `lib/dodojo-send-actions.test.ts` :

```ts
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase, type QueryResult } from '@/lib/__tests__/supabase-mock';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/dodojo/mcp', () => ({ addTask: vi.fn() }));

import { sendToDodojo } from './dodojo-send-actions';
import { createClient } from '@/lib/supabase/server';
import { addTask } from '@/lib/dodojo/mcp';
import { revalidatePath } from 'next/cache';

const CARD = '11111111-1111-4111-8111-111111111111';
const QUEST = '22222222-2222-4222-8222-222222222222';
const STEP_A = '33333333-3333-4333-8333-333333333333';
const STEP_B = '44444444-4444-4444-8444-444444444444';
const STEP_DONE = '55555555-5555-4555-8555-555555555555';
const T_QUEST = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const T_A = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const T_B = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const addTaskMock = vi.mocked(addTask);

function stepRow(id: string, order: number, label: string, o: Record<string, unknown> = {}) {
  return { id, quest_id: QUEST, label, sequence_order: order, is_completed: false, dodojo_task_id: null, dodojo_sent_at: null, ...o };
}

function questRow(o: Record<string, unknown> = {}): QueryResult {
  return {
    data: {
      id: QUEST, card_id: CARD, title: 'Poser le carrelage', instruction_details: '', sequence_order: 1,
      is_completed: false, dodojo_task_id: null, dodojo_sent_at: null,
      cards: { status: 'HAND', origin_title: 'Salle de bain', name_base: 'Aquaflamme' },
      quest_steps: [],
      ...o,
    },
    error: null,
  };
}

function useSupabase(responses: QueryResult[]): MockSupabase {
  const client = makeSupabase({ user: { id: 'user-1' }, responses });
  (createClient as unknown as Mock).mockResolvedValue(client);
  return client;
}

const WRITE_OK: QueryResult = { count: 1, error: null };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('sendToDodojo — gardes', () => {
  it('ids non UUID → refus sans requête', async () => {
    const client = useSupabase([]);
    await expect(sendToDodojo('card-1', { kind: 'quest', questId: QUEST }, 'send')).resolves.toMatchObject({ ok: false });
    expect(client.from).not.toHaveBeenCalled();
    expect(addTaskMock).not.toHaveBeenCalled();
  });

  it('carte hors HAND → refus, aucune tâche créée', async () => {
    useSupabase([questRow({ cards: { status: 'DECK', origin_title: null, name_base: 'X' } })]);
    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({
      ok: false, sent: 0, total: 0, error: "Cette carte n'est plus dans l'Exposition.",
    });
    expect(addTaskMock).not.toHaveBeenCalled();
  });

  it('quête d’une autre carte → introuvable', async () => {
    useSupabase([questRow({ card_id: '99999999-9999-4999-8999-999999999999' })]);
    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toMatchObject({
      ok: false, error: 'Quête introuvable',
    });
  });

  it('élément coché entre-temps → refus', async () => {
    useSupabase([questRow({ is_completed: true })]);
    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toMatchObject({
      ok: false, error: 'Cet élément est déjà coché.',
    });
    expect(addTaskMock).not.toHaveBeenCalled();
  });

  it('déjà envoyé en mode send → refus', async () => {
    useSupabase([questRow({ dodojo_task_id: T_QUEST })]);
    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toMatchObject({
      ok: false, error: 'Déjà envoyé dans Dodojo.',
    });
  });
});

describe('sendToDodojo — envoi', () => {
  it('quête sans sous-étape : une tâche, id et date enregistrés, revalidation', async () => {
    const client = useSupabase([questRow(), WRITE_OK]);
    addTaskMock.mockResolvedValue({ ok: true, taskId: T_QUEST });

    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({ ok: true, sent: 1 });

    expect(addTaskMock).toHaveBeenCalledWith(client, 'user-1', { title: 'Poser le carrelage · Salle de bain', parentId: undefined });
    const [payload, options] = client._builder.update.mock.calls[0];
    expect(payload).toMatchObject({ dodojo_task_id: T_QUEST });
    expect(typeof payload.dodojo_sent_at).toBe('string');
    expect(options).toEqual({ count: 'exact' });
    expect(client.from).toHaveBeenCalledWith('quests');
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('quête à sous-étapes : tâche puis sous-tâches rattachées, sous-étape cochée exclue', async () => {
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle'), stepRow(STEP_DONE, 2, 'Mesurer', { is_completed: true }), stepRow(STEP_B, 3, 'Coller')];
    const client = useSupabase([questRow({ quest_steps: steps }), WRITE_OK, WRITE_OK, WRITE_OK]);
    addTaskMock
      .mockResolvedValueOnce({ ok: true, taskId: T_QUEST })
      .mockResolvedValueOnce({ ok: true, taskId: T_A })
      .mockResolvedValueOnce({ ok: true, taskId: T_B });

    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({ ok: true, sent: 3 });

    expect(addTaskMock.mock.calls.map(c => c[2])).toEqual([
      { title: 'Poser le carrelage · Salle de bain', parentId: undefined },
      { title: 'Acheter la colle', parentId: T_QUEST },
      { title: 'Coller', parentId: T_QUEST },
    ]);
    expect(client.from).toHaveBeenCalledWith('quest_steps');
  });

  it('échec au 2e appel : arrêt, ids déjà créés conservés, message partiel', async () => {
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle'), stepRow(STEP_B, 2, 'Coller')];
    const client = useSupabase([questRow({ quest_steps: steps }), WRITE_OK]);
    addTaskMock.mockResolvedValueOnce({ ok: true, taskId: T_QUEST }).mockResolvedValueOnce({ ok: false, reason: 'unavailable' });

    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({
      ok: false, sent: 1, total: 3, error: 'Envoi partiel (1/3) — réessayer',
    });
    expect(addTaskMock).toHaveBeenCalledTimes(2);
    expect(client._builder.update).toHaveBeenCalledTimes(1);
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('reprise : seules les sous-étapes manquantes, rattachées à la tâche existante', async () => {
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle', { dodojo_task_id: T_A }), stepRow(STEP_B, 2, 'Coller')];
    useSupabase([questRow({ dodojo_task_id: T_QUEST, quest_steps: steps }), WRITE_OK]);
    addTaskMock.mockResolvedValueOnce({ ok: true, taskId: T_B });

    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({ ok: true, sent: 1 });
    expect(addTaskMock).toHaveBeenCalledWith(expect.anything(), 'user-1', { title: 'Coller', parentId: T_QUEST });
  });

  it('renvoi : nouvelle tâche parente, sous-tâches rattachées à la nouvelle', async () => {
    const NEW_PARENT = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle', { dodojo_task_id: T_A })];
    useSupabase([questRow({ dodojo_task_id: T_QUEST, quest_steps: steps }), WRITE_OK, WRITE_OK]);
    addTaskMock.mockResolvedValueOnce({ ok: true, taskId: NEW_PARENT }).mockResolvedValueOnce({ ok: true, taskId: T_B });

    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'resend')).resolves.toEqual({ ok: true, sent: 2 });
    expect(addTaskMock.mock.calls[1][2]).toEqual({ title: 'Acheter la colle', parentId: NEW_PARENT });
  });

  it('sous-étape seule : tâche de premier niveau avec le projet', async () => {
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle')];
    useSupabase([questRow({ quest_steps: steps }), WRITE_OK]);
    addTaskMock.mockResolvedValueOnce({ ok: true, taskId: T_A });

    await expect(sendToDodojo(CARD, { kind: 'step', questId: QUEST, stepId: STEP_A }, 'send')).resolves.toEqual({ ok: true, sent: 1 });
    expect(addTaskMock).toHaveBeenCalledWith(expect.anything(), 'user-1', { title: 'Acheter la colle · Salle de bain', parentId: undefined });
  });

  it.each([
    ['reconnect', 'Connexion Dodojo expirée — reconnecte-la dans ton profil.'],
    ['absent', "Dodojo n'est pas connecté."],
    ['tool_error', 'Envoi vers Dodojo impossible — réessaie plus tard.'],
  ] as const)('premier appel en échec (%s) → message dédié, pas de revalidation', async (reason, message) => {
    useSupabase([questRow()]);
    addTaskMock.mockResolvedValueOnce({ ok: false, reason });
    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({
      ok: false, sent: 0, total: 1, error: message,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('écriture en base en échec après création → arrêt', async () => {
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle')];
    useSupabase([questRow({ quest_steps: steps }), { count: 0, error: null }]);
    addTaskMock.mockResolvedValueOnce({ ok: true, taskId: T_QUEST });
    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({
      ok: false, sent: 0, total: 2, error: 'Envoi vers Dodojo impossible — réessaie plus tard.',
    });
    expect(addTaskMock).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Lancer (échec attendu)**

Run: `npx vitest run lib/dodojo-send-actions.test.ts`
Expected : FAIL, `Failed to resolve import "./dodojo-send-actions"`.

- [ ] **Step 3: Implémenter**

Créer `lib/dodojo-send-actions.ts` :

```ts
// lib/dodojo-send-actions.ts
// Server Action d'envoi vers Dodojo (RG-25, ADR-09). Seul export exécutable :
// sendToDodojo (chaque export d'un module 'use server' est un endpoint public).
'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/auth-user';
import { EDIT_MESSAGES } from '@/lib/quest-edit';
import { addTask, type ToolFailure } from '@/lib/dodojo/mcp';
import { buildSendPlan, type SendMode, type SendTarget } from '@/lib/dodojo/send';
import { DODOJO_MESSAGES } from '@/lib/dodojo/shared';
import type { Quest, QuestStep } from '@/types';

export type SendResult = { ok: true; sent: number } | { ok: false; sent: number; total: number; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QUEST_COLUMNS =
  'id, card_id, title, instruction_details, sequence_order, is_completed, dodojo_task_id, dodojo_sent_at, ' +
  'cards!inner(status, origin_title, name_base), ' +
  'quest_steps(id, quest_id, label, sequence_order, is_completed, dodojo_task_id, dodojo_sent_at)';

type QuestRow = Omit<Quest, 'steps'> & {
  cards: { status: string; origin_title: string | null; name_base: string };
  quest_steps: QuestStep[] | null;
};

function failureMessage(reason: ToolFailure, sent: number, total: number): string {
  if (sent > 0) return DODOJO_MESSAGES.partial(sent, total);
  if (reason === 'reconnect') return DODOJO_MESSAGES.expired;
  if (reason === 'absent') return DODOJO_MESSAGES.notConnected;
  return DODOJO_MESSAGES.sendFailed;
}

export async function sendToDodojo(cardId: string, target: SendTarget, mode: SendMode): Promise<SendResult> {
  const refuse = (error: string): SendResult => ({ ok: false, sent: 0, total: 0, error });
  const ids = target.kind === 'step' ? [cardId, target.questId, target.stepId] : [cardId, target.questId];
  if (!ids.every(id => typeof id === 'string' && UUID_RE.test(id)) || (mode !== 'send' && mode !== 'resend')) {
    return refuse(DODOJO_MESSAGES.sendFailed);
  }

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return refuse(auth.error);

  // RG-25 : statut HAND et coche relus en base, jamais déduits de l'UI.
  const { data, error } = await supabase.from('quests').select(QUEST_COLUMNS).eq('id', target.questId).single();
  const row = data as QuestRow | null;
  if (error || !row || row.card_id !== cardId) return refuse('Quête introuvable');
  if (row.cards.status !== 'HAND') return refuse(EDIT_MESSAGES.notInHand);

  const { cards: card, quest_steps: steps, ...questFields } = row;
  const quest: Quest = { ...questFields, steps: steps ?? [] };
  const plan = buildSendPlan(card, quest, target, mode);
  if (!plan.ok) {
    if (plan.reason === 'completed') return refuse(DODOJO_MESSAGES.completed);
    if (plan.reason === 'alreadySent') return refuse(DODOJO_MESSAGES.alreadySent);
    return refuse('Sous-étape introuvable');
  }

  const total = plan.tasks.length;
  let parentTaskId = mode === 'resend' ? null : quest.dodojo_task_id ?? null;
  let sent = 0;
  const stop = (message: string): SendResult => {
    if (sent > 0) revalidatePath('/exposition');
    return { ok: false, sent, total, error: message };
  };

  // Séquentiel : arrêt au premier échec, les ids déjà créés restent enregistrés
  // et la relance n'enverra que le manquant.
  for (const task of plan.tasks) {
    if (task.underQuest && !parentTaskId) {
      console.error('[sendToDodojo] tâche parente absente pour une sous-tâche');
      return stop(failureMessage('tool_error', sent, total));
    }
    const created = await addTask(supabase, auth.userId, {
      title: task.title,
      parentId: task.underQuest ? parentTaskId ?? undefined : undefined,
    });
    if (!created.ok) return stop(failureMessage(created.reason, sent, total));

    const { error: writeError, count } = await supabase
      .from(task.table)
      .update({ dodojo_task_id: created.taskId, dodojo_sent_at: new Date().toISOString() }, { count: 'exact' })
      .eq('id', task.id);
    if (writeError || count === 0) {
      // La tâche existe dans Dodojo sans id enregistré : une relance la doublera.
      console.error('[sendToDodojo] id de tâche non enregistré', task.table, writeError?.message ?? 'aucune ligne');
      return stop(failureMessage('tool_error', sent, total));
    }
    if (task.table === 'quests') parentTaskId = created.taskId;
    sent++;
  }

  revalidatePath('/exposition');
  return { ok: true, sent };
}
```

- [ ] **Step 4: Lancer les tests, tsc et lint**

Run: `npx vitest run lib/dodojo-send-actions.test.ts && npx tsc --noEmit && npx eslint lib/dodojo-send-actions.ts lib/dodojo-send-actions.test.ts`
Expected : PASS. Le test « sous-étape seule » attend `parentId: undefined` : garder la clé présente avec la valeur `undefined` (comme le code ci-dessus) pour que `toHaveBeenCalledWith` l'accepte.

- [ ] **Step 5: Commit**

```bash
git add lib/dodojo-send-actions.ts lib/dodojo-send-actions.test.ts
git commit -m "feat: send quests and steps to Dodojo with resumable partial sends

Co-Authored-By: <modèle auteur>"
```

---

### Task 4: Menu « ⋯ » d'envoi (`components/card/DodojoSendMenu.tsx`)

**Files:**
- Create: `components/card/DodojoSendMenu.tsx`
- Test: `components/card/DodojoSendMenu.test.tsx`

**Interfaces:**
- Consumes: `sendToDodojo`, `type SendResult` (Task 3) ; `formatSentDate`, `type SendTarget`, `type SendMode` (Task 2) ; `DODOJO_MESSAGES` (Task 2) ; `useToast` (`components/ui/ToastProvider.tsx` : `showToast(message, { action?: { label, onClick }, durationMs? })`) ; `ConfirmDialog` (`components/ui/ConfirmDialog.tsx`, boutons « Annuler » et `confirmLabel`).
- Produces: `DodojoSendMenu(props: { cardId: string; target: SendTarget; label: string; status: 'connected' | 'reconnect'; sent: boolean; sentAt: string | null; dodojoUrl: string; navigate?: (url: string) => void; openExternal?: (url: string) => void })`. `label` = titre de la quête ou libellé de la sous-étape (nom accessible « Actions : {label} »). `navigate`/`openExternal` sont injectés par les tests (défauts : `window.location.assign`, `window.open(url, '_blank', 'noopener,noreferrer')`).

- [ ] **Step 1: Écrire les tests**

Créer `components/card/DodojoSendMenu.test.tsx` :

```tsx
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/dodojo-send-actions', () => ({ sendToDodojo: vi.fn() }));

import { DodojoSendMenu } from './DodojoSendMenu';
import { sendToDodojo } from '@/lib/dodojo-send-actions';
import { ToastProvider } from '@/components/ui/ToastProvider';

const sendMock = vi.mocked(sendToDodojo);
const BASE = {
  cardId: 'card-1',
  target: { kind: 'quest' as const, questId: 'q1' },
  label: 'Poser le carrelage',
  status: 'connected' as const,
  sent: false,
  sentAt: null,
  dodojoUrl: 'https://dodojo.vercel.app',
};

function renderMenu(props: Partial<React.ComponentProps<typeof DodojoSendMenu>> = {}) {
  const navigate = vi.fn();
  const openExternal = vi.fn();
  render(
    <ToastProvider>
      <DodojoSendMenu {...BASE} navigate={navigate} openExternal={openExternal} {...props} />
    </ToastProvider>
  );
  return { navigate, openExternal };
}

async function openMenu() {
  await userEvent.click(screen.getByRole('button', { name: 'Actions : Poser le carrelage' }));
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('DodojoSendMenu', () => {
  it('ouvre un menu avec « Envoyer vers Dodojo », focus sur l’entrée', async () => {
    renderMenu();
    const trigger = screen.getByRole('button', { name: 'Actions : Poser le carrelage' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await openMenu();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' })).toHaveFocus();
  });

  it('Échap ferme le menu et rend le focus au bouton', async () => {
    renderMenu();
    await openMenu();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toHaveFocus();
  });

  it('succès → toast « Envoyé dans Dodojo » avec « Ouvrir Dodojo »', async () => {
    sendMock.mockResolvedValue({ ok: true, sent: 1 });
    const { openExternal } = renderMenu();
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(sendMock).toHaveBeenCalledWith('card-1', { kind: 'quest', questId: 'q1' }, 'send');
    expect(await screen.findByRole('status')).toHaveTextContent('Envoyé dans Dodojo');
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir Dodojo' }));
    expect(openExternal).toHaveBeenCalledWith('https://dodojo.vercel.app');
  });

  it('envoi partiel → message et « Réessayer » qui relance en mode send', async () => {
    sendMock
      .mockResolvedValueOnce({ ok: false, sent: 1, total: 3, error: 'Envoi partiel (1/3) — réessayer' })
      .mockResolvedValueOnce({ ok: true, sent: 2 });
    renderMenu();
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Envoi partiel (1/3) — réessayer');
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(sendMock).toHaveBeenCalledTimes(2));
    expect(sendMock.mock.calls[1][2]).toBe('send');
  });

  it('échec sans tâche créée → message seul, sans action', async () => {
    sendMock.mockResolvedValue({ ok: false, sent: 0, total: 1, error: 'Envoi vers Dodojo impossible — réessaie plus tard.' });
    renderMenu();
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    const toast = await screen.findByRole('status');
    expect(toast).toHaveTextContent('Envoi vers Dodojo impossible — réessaie plus tard.');
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument();
  });

  it('action qui rejette (réseau) → message d’échec', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    sendMock.mockRejectedValue(new Error('network'));
    renderMenu();
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Envoi vers Dodojo impossible — réessaie plus tard.');
  });

  it('bouton ⋯ désactivé pendant l’envoi (pas de double envoi)', async () => {
    let resolve: (value: { ok: true; sent: number }) => void = () => {};
    sendMock.mockReturnValue(new Promise(r => { resolve = r; }));
    renderMenu();
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toBeDisabled();
    resolve({ ok: true, sent: 1 });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toBeEnabled());
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('déjà envoyé → « Renvoyer vers Dodojo » avec confirmation datée', async () => {
    sendMock.mockResolvedValue({ ok: true, sent: 1 });
    renderMenu({ sent: true, sentAt: '2026-10-15T08:00:00.000Z' });
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Renvoyer vers Dodojo' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Renvoyer vers Dodojo ?');
    expect(dialog).toHaveTextContent(
      'Déjà envoyé le 15 octobre 2026. Un nouvel envoi crée un doublon, que Dodojo ne permet pas de supprimer.'
    );
    expect(sendMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Renvoyer' }));
    await waitFor(() => expect(sendMock).toHaveBeenCalledWith('card-1', { kind: 'quest', questId: 'q1' }, 'resend'));
  });

  it('renvoi annulé → aucun envoi', async () => {
    renderMenu({ sent: true, sentAt: '2026-10-15T08:00:00.000Z' });
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Renvoyer vers Dodojo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('connexion à reconnecter → toast d’expiration et lien profil, sans appel serveur', async () => {
    const { navigate } = renderMenu({ status: 'reconnect' });
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Connexion Dodojo expirée — reconnecte-la dans ton profil.');
    expect(sendMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le profil' }));
    expect(navigate).toHaveBeenCalledWith('/profil');
  });
});
```

- [ ] **Step 2: Lancer (échec attendu)**

Run: `npx vitest run components/card/DodojoSendMenu.test.tsx`
Expected : FAIL, `Failed to resolve import "./DodojoSendMenu"`.

- [ ] **Step 3: Implémenter**

Créer `components/card/DodojoSendMenu.tsx` :

```tsx
// components/card/DodojoSendMenu.tsx
// Menu « ⋯ » d'une quête ou d'une sous-étape non cochée (RG-25) : envoi vers
// Dodojo, renvoi confirmé, toasts de résultat. Premier occupant du menu « ⋯ »
// de l'inspecteur (le découpage IA, #162, y ajoutera son entrée).
'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { sendToDodojo, type SendResult } from '@/lib/dodojo-send-actions';
import { formatSentDate, type SendMode, type SendTarget } from '@/lib/dodojo/send';
import { DODOJO_MESSAGES } from '@/lib/dodojo/shared';
import { useToast } from '@/components/ui/ToastProvider';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface DodojoSendMenuProps {
  cardId: string;
  target: SendTarget;
  /** Titre de la quête ou libellé de la sous-étape (nom accessible du bouton). */
  label: string;
  status: 'connected' | 'reconnect';
  sent: boolean;
  sentAt: string | null;
  dodojoUrl: string;
  /** Injectés par les tests. */
  navigate?: (url: string) => void;
  openExternal?: (url: string) => void;
}

const PARTIAL_TOAST_MS = 8000;

export function DodojoSendMenu({
  cardId,
  target,
  label,
  status,
  sent,
  sentAt,
  dodojoUrl,
  navigate = url => window.location.assign(url),
  openExternal = url => window.open(url, '_blank', 'noopener,noreferrer'),
}: DodojoSendMenuProps) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { showToast } = useToast();
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    itemRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    }
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  function run(mode: SendMode) {
    startTransition(async () => {
      let result: SendResult;
      try {
        result = await sendToDodojo(cardId, target, mode);
      } catch (error) {
        console.error('[DodojoSendMenu] envoi', error instanceof Error ? error.message : error);
        showToast(DODOJO_MESSAGES.sendFailed);
        return;
      }
      if (result.ok) {
        showToast(DODOJO_MESSAGES.sent, {
          action: { label: DODOJO_MESSAGES.openDodojo, onClick: () => openExternal(dodojoUrl) },
        });
        return;
      }
      showToast(
        result.error,
        result.sent > 0
          ? { action: { label: DODOJO_MESSAGES.retry, onClick: () => run('send') }, durationMs: PARTIAL_TOAST_MS }
          : undefined
      );
    });
  }

  function choose() {
    setOpen(false);
    if (status === 'reconnect') {
      showToast(DODOJO_MESSAGES.expired, {
        action: { label: DODOJO_MESSAGES.openProfile, onClick: () => navigate('/profil') },
        durationMs: PARTIAL_TOAST_MS,
      });
      return;
    }
    if (sent) setConfirming(true);
    else run('send');
  }

  return (
    <div ref={containerRef} className="relative flex-shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Actions : ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={isPending}
        onClick={() => setOpen(value => !value)}
        className="flex h-11 w-11 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={`Actions : ${label}`}
          className="absolute right-0 top-full z-10 mt-1 w-56 rounded-md border border-surface-raised bg-surface p-1 shadow-lg"
        >
          <button
            ref={itemRef}
            type="button"
            role="menuitem"
            onClick={choose}
            className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm text-ink transition-colors hover:bg-surface-raised"
          >
            {sent && status === 'connected' ? DODOJO_MESSAGES.resend : DODOJO_MESSAGES.send}
          </button>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        title={DODOJO_MESSAGES.resendTitle}
        description={DODOJO_MESSAGES.resendBody(sentAt ? formatSentDate(sentAt) : '—')}
        confirmLabel={DODOJO_MESSAGES.resendConfirm}
        onConfirm={() => {
          setConfirming(false);
          run('resend');
        }}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
```

- [ ] **Step 4: Lancer les tests, tsc et lint**

Run: `npx vitest run components/card/DodojoSendMenu.test.tsx && npx tsc --noEmit && npx eslint components/card/DodojoSendMenu.tsx components/card/DodojoSendMenu.test.tsx`
Expected : PASS, sortie propre.

- [ ] **Step 5: Commit**

```bash
git add components/card/DodojoSendMenu.tsx components/card/DodojoSendMenu.test.tsx
git commit -m "feat: add Dodojo send menu for quests and steps

Co-Authored-By: <modèle auteur>"
```

---

### Task 5: Branchement dans l'inspecteur, l'Exposition et « Prochaines quêtes »

**Files:**
- Modify: `components/card/CardInspector.tsx` (prop `dodojo`, menu et badge par ligne)
- Modify: `components/card/ExpositionClient.tsx` (prop `dodojo`, badge de ligne)
- Modify: `app/exposition/page.tsx` (statut Dodojo)
- Test: `components/card/CardInspector.test.tsx` (nouveau `describe`), `components/card/ExpositionClient.nextQuests.test.tsx` (nouveau test)

**Interfaces:**
- Consumes: `DodojoSendMenu` (Task 4) ; `isSent`, `nextActionInDodojo` (Task 2) ; `DODOJO_MESSAGES.inDodojo` ; `DodojoStatus` (`lib/dodojo/shared.ts`) ; `getDodojoStatus(db, userId)` (`lib/dodojo/connection.ts`) ; `dodojoBaseUrl()` (`lib/dodojo/oauth.ts`) ; `isTempId(id)` (`lib/quest-edit.ts`).
- Produces: prop `dodojo?: { status: DodojoStatus; url: string }` sur `CardInspector` et `ExpositionClient`.

- [ ] **Step 1: Écrire les tests de l'inspecteur**

Dans `components/card/CardInspector.test.tsx`, ajouter le mock en tête (après les autres `vi.mock`) :

```ts
vi.mock('@/lib/dodojo-send-actions', () => ({ sendToDodojo: vi.fn() }));
```

puis en fin de fichier :

```tsx
describe('Dodojo — menu « ⋯ » et badge (RG-25, issue #151)', () => {
  const DODOJO = { status: 'connected' as const, url: 'https://dodojo.vercel.app' };
  const quests = () => [
    quest({ id: 'q1', sequence_order: 1, title: 'Poser le carrelage' }),
    quest({ id: 'q2', sequence_order: 2, title: 'Peindre', is_completed: true }),
    quest({
      id: 'q3', sequence_order: 3, title: 'Monter le meuble', dodojo_task_id: 't3', dodojo_sent_at: '2026-10-15T08:00:00.000Z',
      steps: [
        step({ id: 's1', quest_id: 'q3', sequence_order: 1, label: 'Déballer', dodojo_task_id: 't-s1' }),
        step({ id: 's2', quest_id: 'q3', sequence_order: 2, label: 'Visser', is_completed: true }),
      ],
    }),
  ];

  it('connecté : un menu par élément non coché, aucun sur un élément coché', () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={DODOJO} />);
    expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions : Monter le meuble' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions : Déballer' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions : Peindre' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions : Visser' })).not.toBeInTheDocument();
  });

  it('élément envoyé : badge « Dans Dodojo » et entrée « Renvoyer »', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={DODOJO} />);
    expect(screen.getAllByText('Dans Dodojo')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Actions : Monter le meuble' }));
    expect(screen.getByRole('menuitem', { name: 'Renvoyer vers Dodojo' })).toBeInTheDocument();
  });

  it.each([
    ['sans prop dodojo', undefined],
    ['connexion absente', { status: 'absent' as const, url: 'https://dodojo.vercel.app' }],
  ])('%s → aucun menu', (_label, dodojo) => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={dodojo} />);
    expect(screen.queryByRole('button', { name: /^Actions :/ })).not.toBeInTheDocument();
  });

  it('carte hors HAND → aucun menu', () => {
    renderWithToast(
      <CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={DODOJO} />
    );
    expect(screen.queryByRole('button', { name: /^Actions :/ })).not.toBeInTheDocument();
  });

  it('à reconnecter → menu visible', () => {
    renderWithToast(
      <CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={{ ...DODOJO, status: 'reconnect' }} />
    );
    expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Écrire le test du badge de « Prochaines quêtes »**

Lire `components/card/ExpositionClient.nextQuests.test.tsx` (helpers de rendu, stub `matchMedia`, fixtures) et y ajouter, dans le même style, un test : une carte `HAND` dont la prochaine action est une quête avec `dodojo_task_id: 't1'` affiche le badge « Dans Dodojo » dans sa ligne du bandeau ; une carte sans id ne l'affiche pas. Ajouter aussi `vi.mock('@/lib/dodojo-send-actions', () => ({ sendToDodojo: vi.fn() }))` en tête si le fichier rend l'inspecteur.

- [ ] **Step 3: Lancer (échec attendu)**

Run: `npx vitest run components/card/CardInspector.test.tsx components/card/ExpositionClient.nextQuests.test.tsx`
Expected : FAIL sur les nouveaux tests (prop `dodojo` inconnue, aucun menu, aucun badge).

- [ ] **Step 4: Brancher `CardInspector`**

Dans `components/card/CardInspector.tsx` :

1. Imports :

```tsx
import { DodojoSendMenu } from '@/components/card/DodojoSendMenu';
import { isSent } from '@/lib/dodojo/send';
import { DODOJO_MESSAGES, type DodojoStatus } from '@/lib/dodojo/shared';
```

et ajouter `isTempId` à l'import existant depuis `@/lib/quest-edit`.

2. Dans `CardInspectorProps`, après `photoCount` :

```tsx
  /** RG-25 : état de la connexion Dodojo et URL de Dodojo (Exposition seulement). */
  dodojo?: { status: DodojoStatus; url: string };
```

et ajouter `dodojo` à la déstructuration des props de `CardInspector`.

3. Après `const isEditing = editing && canEdit;` :

```tsx
  // RG-25 : menu « ⋯ » d'envoi sur les éléments non cochés d'une carte HAND,
  // masqué si Dodojo n'est pas connecté du tout.
  const dodojoMenu = canEdit && dodojo && dodojo.status !== 'absent' ? { status: dodojo.status, url: dodojo.url } : null;
```

4. Ajouter, avant le `return` du composant, un petit rendu de badge réutilisé par les deux lignes :

```tsx
  const dodojoBadge = (
    <span className="flex-shrink-0 rounded-full bg-surface-raised px-2 py-0.5 text-[0.6875rem] font-medium text-muted no-underline">
      {DODOJO_MESSAGES.inDodojo}
    </span>
  );
```

5. Ligne de quête (mode lecture) : envelopper le `<label>` existant et le menu dans un conteneur flex. Remplacer l'ouverture `<label className={[ 'flex items-start gap-3 rounded-md p-2 transition-colors', … ].join(' ')}>` … `</label>` par :

```tsx
                          <div className="flex items-start gap-1">
                            <label
                              className={[
                                'flex min-w-0 flex-1 items-start gap-3 rounded-md p-2 transition-colors',
                                hasSteps ? '' : 'cursor-pointer hover:bg-surface',
                              ].join(' ')}
                            >
                              {/* … contenu du label inchangé … */}
                            </label>
                            {dodojoMenu && !questChecked && !isTempId(quest.id) && (
                              <DodojoSendMenu
                                cardId={card.id}
                                target={{ kind: 'quest', questId: quest.id }}
                                label={quest.title}
                                status={dodojoMenu.status}
                                sent={isSent(quest, { kind: 'quest', questId: quest.id })}
                                sentAt={quest.dodojo_sent_at ?? null}
                                dodojoUrl={dodojoMenu.url}
                              />
                            )}
                          </div>
```

et, dans le `<p>` du titre de la quête, après l'icône cadenas `{hasSteps && (<svg …/>)}`, ajouter `{quest.dodojo_task_id && dodojoBadge}`.

6. Ligne de sous-étape : même principe. Remplacer le `<label className="flex cursor-pointer items-start gap-2 rounded-md p-1 transition-colors hover:bg-surface">` … `</label>` par :

```tsx
                                      <div className="flex items-start gap-1">
                                        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 rounded-md p-1 transition-colors hover:bg-surface">
                                          {/* … input inchangé … */}
                                          <span className={['flex items-center gap-1.5 text-xs leading-snug', stepChecked ? 'text-muted line-through' : 'text-ink'].join(' ')}>
                                            {s.label}
                                            {s.dodojo_task_id && dodojoBadge}
                                          </span>
                                        </label>
                                        {dodojoMenu && !stepChecked && !isTempId(s.id) && (
                                          <DodojoSendMenu
                                            cardId={card.id}
                                            target={{ kind: 'step', questId: quest.id, stepId: s.id }}
                                            label={s.label}
                                            status={dodojoMenu.status}
                                            sent={isSent(quest, { kind: 'step', questId: quest.id, stepId: s.id })}
                                            sentAt={s.dodojo_sent_at ?? null}
                                            dodojoUrl={dodojoMenu.url}
                                          />
                                        )}
                                      </div>
```

Le nom accessible des cases (`aria-label={quest.title}` / `aria-label={s.label}`) ne change pas : les tests existants les ciblent par titre.

- [ ] **Step 5: Brancher `ExpositionClient`**

Dans `components/card/ExpositionClient.tsx` :

1. Imports : `import { nextActionInDodojo } from '@/lib/dodojo/send';` et `import { DODOJO_MESSAGES, type DodojoStatus } from '@/lib/dodojo/shared';`.
2. Ajouter la prop (déstructuration et type) :

```tsx
  /** RG-25 : état de la connexion Dodojo et URL de Dodojo, lus côté serveur. */
  dodojo?: { status: DodojoStatus; url: string };
```

3. Dans le calcul de `rows`, remplacer la construction de `badges` par :

```tsx
    const badges: NextQuestRow['badges'] = days !== undefined ? [{ id: 'dormant', label: dormantLabel(days) }] : [];
    if (nextActionInDodojo(card.quests, action)) badges.push({ id: 'dodojo', label: DODOJO_MESSAGES.inDodojo });
```

et mettre à jour le commentaire au-dessus (« Badge « Assoupie » (RG-22) et « Dans Dodojo » (RG-25) »).
4. Passer `dodojo={dodojo}` à `<CardInspector … />`.

- [ ] **Step 6: Lire le statut dans `app/exposition/page.tsx`**

Ajouter les imports :

```tsx
import { getDodojoStatus } from '@/lib/dodojo/connection';
import { dodojoBaseUrl } from '@/lib/dodojo/oauth';
import type { DodojoStatus } from '@/lib/dodojo/shared';
```

Ajouter la fonction :

```tsx
// RG-25 : Dodojo est accessoire ici — une erreur de lecture masque le menu
// d'envoi (état « absent ») au lieu de faire échouer toute l'Exposition.
async function getDodojoView(): Promise<{ status: DodojoStatus; url: string }> {
  const url = dodojoBaseUrl();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'absent', url };
  try {
    return { status: await getDodojoStatus(supabase, user.id), url };
  } catch (error) {
    console.error('[exposition] statut Dodojo illisible', error instanceof Error ? error.message : error);
    return { status: 'absent', url };
  }
}
```

et remplacer le composant de page :

```tsx
export default async function ExpositionPage() {
  const [{ cards, dormantDaysById, photoCountById }, dodojo] = await Promise.all([getExpositionData(), getDodojoView()]);
  return (
    <ExpositionClient initialCards={cards} dormantDaysById={dormantDaysById} photoCountById={photoCountById} dodojo={dodojo} />
  );
}
```

`select('*')` sur `quests` et `quest_steps` remonte déjà `dodojo_task_id`/`dodojo_sent_at` : aucune autre modification de requête.

- [ ] **Step 7: Lancer les tests ciblés puis la suite complète, lint et build**

Run: `npx vitest run components/card/CardInspector.test.tsx components/card/ExpositionClient.nextQuests.test.tsx`
Expected : PASS.

Run: `npm run test:run && npm run lint && npm run build`
Expected : tout vert. Si une suite qui rend `CardInspector` (`ExpositionClient*.test.tsx`, `PantheonClient.test.tsx`, `a11y.test.tsx`…) échoue à l'import de `@/lib/dodojo-send-actions`, y ajouter `vi.mock('@/lib/dodojo-send-actions', () => ({ sendToDodojo: vi.fn() }))` et le noter dans le rapport.

- [ ] **Step 8: Commit**

```bash
git add components/card/CardInspector.tsx components/card/ExpositionClient.tsx app/exposition/page.tsx components/card/CardInspector.test.tsx components/card/ExpositionClient.nextQuests.test.tsx
git commit -m "feat: send to Dodojo from the inspector and show Dodojo badges

Co-Authored-By: <modèle auteur>"
```

(Ajouter au `git add` toute autre suite de tests modifiée à l'étape 7.)

---

### Task 6: Documentation

**Files:**
- Modify: `components/card/CLAUDE.md`
- Modify: `lib/CLAUDE.md`
- Modify: `CLAUDE.md` (racine)
- Modify: `docs/features/dodojo.md`
- Add: `docs/superpowers/plans/2026-10-15-dodojo-envoi-issue-151b.md` (ce plan, non suivi)

- [ ] **Step 1: `components/card/CLAUDE.md`**

1. Dans l'entrée « Mode édition des quêtes (RG-19/RG-20, issue #158) », remplacer la phrase « **Menu « ⋯ » volontairement non livré** : il arrive avec la première feature qui l'utilise (#162 ou #151) — ne pas l'ajouter ici. » par : « **Menu « ⋯ »** : livré par #151 (`DodojoSendMenu`, voir l'entrée Dodojo) ; le découpage IA (#162) y ajoutera son entrée. »
2. Dans l'entrée « Bandeau « Prochaines quêtes » », remplacer « « Dans Dodojo » (`id: 'dodojo'`, #151) reste à brancher. » par « « Dans Dodojo » (`id: 'dodojo'`, #151) si l'élément de la prochaine action a un `dodojo_task_id` (`nextActionInDodojo`, `lib/dodojo/send.ts`). »
3. Ajouter en fin de fichier :

```markdown
**Envoi vers Dodojo depuis l'inspecteur (RG-25, issue #151)** — `DodojoSendMenu.tsx` est le menu « ⋯ » d'une quête ou d'une sous-étape **non cochée** d'une carte `HAND` ; `CardInspector` le monte seulement si sa prop `dodojo` (`{ status, url }`, lue côté serveur par `app/exposition/page.tsx`) n'est pas `absent`, et jamais sur un id `tmp-`. Le bouton « ⋯ » et le `<label>` de la case sont **frères** dans un conteneur flex : un bouton dans le `<label>` cocherait la case au clic. Le composant appelle lui-même `sendToDodojo` et affiche les toasts (`Envoyé dans Dodojo` + « Ouvrir Dodojo », envoi partiel + « Réessayer », expiration + « Ouvrir le profil ») ; le bouton « ⋯ » est **désactivé pendant l'envoi** (un double envoi crée des doublons définitifs côté Dodojo). « Renvoyer vers Dodojo » passe par `ConfirmDialog`. Badge « Dans Dodojo » à côté du titre dès qu'un `dodojo_task_id` existe (une quête partiellement envoyée l'affiche aussi ; son entrée reste « Envoyer » pour reprendre le manquant). Pantheon et Réserve ne passent pas `dodojo`. Les tests de tout composant qui rend `CardInspector` mockent `@/lib/dodojo-send-actions`. Tests : `DodojoSendMenu.test.tsx`, `CardInspector.test.tsx` (« Dodojo — menu « ⋯ » et badge »), `ExpositionClient.nextQuests.test.tsx`.
```

- [ ] **Step 2: `lib/CLAUDE.md`**

Ajouter en fin de fichier :

```markdown
**Dodojo : envoi par MCP (RG-25, issue #151, PR b)** — `lib/dodojo/mcp.ts` (`callDodojoTool`, `addTask`, `parseCreatedTaskId`) : `POST <DODOJO_BASE_URL>/api/mcp`, JSON-RPC sans état ; un **401** déclenche `getValidAccessToken(…, { forceRefresh: true })` puis **un seul** rejeu ; 429/5xx/réseau/JSON illisible → `unavailable` ; `isError` ou erreur JSON-RPC → `tool_error`. **Piège : `add_task` renvoie du TEXTE**, pas du JSON — `Tache ajoutee (id <uuid>) pour le …` (tâche, sans accents) ou `Sous-tâche ajoutée (id <uuid>).` ; l'id se lit par regex sur `(id <uuid>)`, couverte par un test de contrat sur ces sorties réelles. Ne jamais envoyer `day` avec `parent_id` (Dodojo le refuse). `lib/dodojo/send.ts` est **pur** (importable côté client) : titres (`<libellé> · <projet>` pour une tâche de premier niveau, libellé seul pour une sous-tâche, ≤ 140 en `.length` JS comme Dodojo, coupe par graphème), `isSent`, `buildSendPlan` (« send » = reprise du manquant, « resend » = tout recréer), `nextActionInDodojo`. `lib/dodojo-send-actions.ts` (`sendToDodojo`, seul export exécutable) relit quête, carte et sous-étapes en base (garde `HAND`, élément non coché, UUID validés), crée les tâches **séquentiellement**, écrit `dodojo_task_id`/`dodojo_sent_at` après chacune (`count: 'exact'`) et s'arrête au premier échec : les ids déjà créés restent, la relance n'envoie que le manquant. Un échec d'écriture après création laisse une tâche Dodojo sans id (doublon possible à la relance, accepté et loggé). L'envoi ne touche pas `last_activity_at` (pas une activité RG-22).
```

- [ ] **Step 3: `CLAUDE.md` racine**

Remplacer la ligne RG-25 de « Règles métier critiques » par :

```markdown
- **RG-25** : en cours (#151) — connexion Dodojo depuis `/profil` (PR a) et envoi depuis l'inspecteur (PR b, menu « ⋯ ») livrés ; synchro retour RG-26 (PR c) à venir. Prérequis de déploiement : migration `20261015120000_dodojo.sql` et `DODOJO_TOKEN_ENC_KEY` (`ADR.md`).
```

- [ ] **Step 4: `docs/features/dodojo.md`**

Dans le tableau « Textes », ajouter les lignes :

```markdown
| Envoi impossible (aucune tâche créée) | « Envoi vers Dodojo impossible — réessaie plus tard. » |
| Envoi partiel | action de toast « Réessayer » (relance de l'envoi du manquant) |
| Connexion expirée (menu « ⋯ ») | toast + action « Ouvrir le profil » (`/profil`) |
| Élément coché ou déjà envoyé (refus serveur) | « Cet élément est déjà coché. » / « Déjà envoyé dans Dodojo. » |
```

Dans RG-25, après la puce **Titre**, ajouter : « Une **sous-tâche** (sous-étape envoyée avec sa quête) porte son libellé seul : sa tâche parente porte déjà le projet. » et après la puce **Échec partiel** : « L'entrée reste « Envoyer vers Dodojo » tant qu'un élément non coché de la quête n'a pas d'id ; elle devient « Renvoyer vers Dodojo » quand tout est envoyé. »

- [ ] **Step 5: Commit (docs + plan)**

```bash
git add components/card/CLAUDE.md lib/CLAUDE.md CLAUDE.md docs/features/dodojo.md docs/superpowers/plans/2026-10-15-dodojo-envoi-issue-151b.md
git commit -m "docs: document Dodojo send flow and MCP text parsing

Co-Authored-By: <modèle auteur>"
```

---

## Fin de branche (contrôleur, pas un sous-agent)

Aucune migration ni variable d'environnement nouvelle : les colonnes et `DODOJO_TOKEN_ENC_KEY` sont en place depuis la PR a.

1. `git push -u origin feat/dodojo-send-151`, PR « Part of #151 » (corps terminé par la ligne d'attribution Claude Code).
2. CI verte (`test`, `e2e`, Vercel).
3. Recette manuelle sur la preview, compte connecté à Dodojo :
   - envoyer une quête sans sous-étape, puis une quête avec sous-étapes (une sous-étape cochée) ;
   - envoyer une sous-étape seule ;
   - vérifier dans Dodojo les titres, les sous-tâches et le jour ;
   - renvoyer un élément (confirmation datée) ;
   - vérifier les badges « Dans Dodojo » dans l'inspecteur et dans « Prochaines quêtes ».
4. Merge en squash, branche supprimée. L'issue #151 reste ouverte jusqu'à la PR c.
