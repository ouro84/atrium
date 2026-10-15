# Dodojo — synchro retour (RG-26, issue #151, PR c/3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cocher dans Atrium les quêtes et sous-étapes cochées dans Dodojo : chaque soir par un cron Vercel, et à la demande via « Synchroniser maintenant » sur `/profil`. Au retour sur `/exposition`, un toast annonce les éléments cochés via Dodojo depuis la dernière visite, et la célébration de stade est rejouée.

**Architecture:** `lib/dodojo/list-tasks.ts` parse le **texte** renvoyé par `list_tasks` avec une regex stricte. `lib/dodojo/sync.ts` (`syncUserFromDodojo`) prend le client Supabase en paramètre et sert aux deux déclencheurs :
- dans le cron `/api/cron/dodojo-sync`, il reçoit le client **service** (`lib/supabase/service.ts`, seul importeur autorisé, vérifié par un test d'architecture), et la route est protégée par `CRON_SECRET` avec une comparaison en temps constant ;
- dans « Synchroniser maintenant », il reçoit le client de **session**, sous RLS normale.

Côté synchro :
- elle coche seulement les feuilles non cochées des cartes `HAND`, retrouvées par `dodojo_task_id` ;
- elle réutilise `syncQuestCompletion`, `maybeArchiveCard` et `touchCardActivity` (RG-07, archivage, RG-22) ;
- elle écrit `synced_from_dodojo_at` sur chaque élément coché.

Côté retour :
- `/exposition` reçoit du serveur les événements de synchro récents ;
- le client compare avec la dernière visite et les stades vus, tous deux mémorisés en `localStorage`.

**Tech Stack:** Next.js 16 App Router (Route Handlers, Server Actions, Server Components), React 19, TypeScript strict, Supabase (RLS + client service), Vercel Cron, Vitest + Testing Library.

**Spec:** `docs/features/dodojo.md` (fait foi, RG-26) · `SPECS_FONCTIONNELLES.md` RG-26 · ADR-09 · issue #151. Déjà livré :
- PR a (#179) : `getValidAccessToken`, `getDodojoStatus`, `DodojoDb`, `DodojoClient` (`/profil`) ;
- PR b (#180) : `callDodojoTool`, `addTask`, `lib/dodojo/send.ts`, `DodojoSendMenu`, badges « Dans Dodojo » ;
- migration `20261015120000_dodojo.sql` (colonne `synced_from_dodojo_at` déjà en base sur `quests` et `quest_steps`, `dodojo_connections.last_synced_at`).

**Contrat `list_tasks` réel** (lu dans `../TODOGaming/lib/mcp-tools.ts:346-384` le 2026-10-15) :
- Arguments : `day` (`'today'` par défaut, ou `'tomorrow'`) et `include_completed` (booléen, `true` par défaut). « Aujourd'hui » est le jour local de l'utilisateur Dodojo (`profiles.timezone`).
- Sortie texte :
  - 1re ligne d'en-tête `Tâches du <AAAA-MM-JJ> — <n> active(s) sur <m> :` ;
  - puis une ligne par tâche ``${indent}${box} ${id} — ${title}${suffix}`` :
    - `indent` vaut 2 espaces pour une sous-tâche dont le parent est listé, sinon rien ;
    - `box` vaut `[x]` ou `[ ]` ;
    - le tiret est U+2014 ;
    - `suffix` est un ` · deadline HH:MM` et/ou ` · EN RETARD` optionnel (séparateur U+00B7) ;
  - les lignes sont séparées par `\n`.
- Jour vide : `Aucune tâche pour le <date>.`. Avec `include_completed: false` uniquement : `Aucune tâche active pour le <date> — tout est déjà fait !`.
- Les tâches abandonnées ne sont jamais listées. Il n'existe que `[x]` et `[ ]`.

**Décisions prises avant le plan (à valider en relisant ce plan) :**
- **Fixture du test de contrat** : la fiche demande une « sortie réelle enregistrée ». Aucune session Dodojo n'est disponible pour les agents. La fixture est donc **reconstruite à l'identique depuis le gabarit du code de Dodojo** (cité ci-dessus), et le vrai format est confirmé par la recette manuelle (« Synchroniser maintenant » sur la preview).
- **Cron** : `vercel.json` `crons: [{ path: '/api/cron/dodojo-sync', schedule: '0 21 * * *' }]`.
  - Vercel appelle la route en `GET` avec l'en-tête `Authorization: Bearer <CRON_SECRET>`.
  - La route est ajoutée à `PUBLIC_PATHS`, puisque le cron s'exécute sans session.
  - Sans en-tête valide, la route répond 401.
  - La comparaison passe par `timingSafeEqual` sur les SHA-256 des deux chaînes, ce qui ne fuit pas la longueur.
  - `maxDuration = 300` ; la route s'arrête de lancer de nouveaux utilisateurs après 240 s.
- **Clé service** : `lib/supabase/service.ts` (`createServiceClient`) n'est importé **que** par la route cron. Un test d'architecture parcourt `app/`, `lib/` et `components/` et échoue si un autre fichier (hors tests) importe ce module ou lit `SUPABASE_SECRET_KEY`. Le paquet `server-only` n'est pas ajouté : il lève sous Vitest, et le test d'architecture garantit davantage.
- **Avec la clé service, chaque requête filtre l'utilisateur** : `quests` et `quest_steps` n'ont pas de `user_id`, le filtre passe donc par la jointure `cards!inner(user_id, status)` (`.eq('cards.user_id', userId)`, resp. `quests!inner(card_id, cards!inner(...))` et `.eq('quests.cards.user_id', userId)`).
- **Coche seulement, idempotente** : l'update porte `.eq('is_completed', false)` et `{ count: 'exact' }`. Un élément déjà coché, ou coché par une autre synchro concurrente, n'est pas recompté.
- **Décoche manuelle** : `toggleQuest`/`toggleQuestStep` remettent `synced_from_dodojo_at` à `null` quand ils décochent ; sinon le badge « Coché via Dodojo » mentirait.
- **Badge** : sur une feuille cochée avec `synced_from_dodojo_at`, le badge « Coché via Dodojo » **remplace** « Dans Dodojo ». Il apparaît aussi dans le Panthéon (lecture seule).
- **Toast de retour** :
  - Texte : « {n} élément(s) coché(s) via Dodojo depuis ta dernière visite. ». Si des cartes ont été archivées par la synchro, on ajoute « « {projet} » a rejoint le Panthéon. » pour une carte, ou « {k} cartes ont rejoint le Panthéon. » au-delà.
  - Première visite (aucun horodatage en `localStorage`) : aucun toast, l'horodatage est simplement posé.
  - Les événements viennent du serveur : éléments dont `synced_from_dodojo_at` date de moins de 30 jours, cartes archivées comprises.
- **Célébration rejouée** : au chargement de `/exposition`, toute carte dont le stade dépasse le stade mémorisé (`localStorage`) joue `celebrateStage`, quelle que soit la cause (synchro ou autre appareil).
  - Les stades mémorisés sont réécrits **à chaque changement** pendant la visite, pour qu'une coche faite sur place ne rejoue pas sa célébration au chargement suivant.
  - `localStorage` est toujours enveloppé de `try/catch` (navigation privée, stockage bloqué) : en cas d'échec, pas de toast et pas de célébration, jamais d'erreur.
- **« Synchroniser maintenant »** (Server Action `syncDodojoNow`, sous la session) :
  - « {n} élément(s) coché(s) » ;
  - « Rien de nouveau dans Dodojo. » ;
  - « Synchronisation impossible — réessaie plus tard. » ;
  - connexion expirée → « Connexion Dodojo expirée. » et `/profil` revalidé, qui passe alors à l'état « à reconnecter ».
- **Points reportés des PR a et b, traités ici** (dans `lib/dodojo/connection.ts`) :
  - l'écriture des tokens rafraîchis est réessayée une fois en cas d'erreur base ;
  - la clé absente n'est loggée qu'une fois par processus ;
  - une ligne supprimée pendant un refresh refusé renvoie `absent`, et non plus `reconnect`.
- **Pas d'e2e** : la synchro réelle exige une connexion OAuth. Le comportement « 401 sans secret » est couvert par les tests unitaires de la route et de `auth-guard`, car en e2e le middleware répondrait aussi 401 sans session et le test ne distinguerait rien.

## Global Constraints

- Branche `feat/dodojo-sync-151`, jamais de commit sur `main`, jamais de merge avant CI verte.
- Commits `type: description` (anglais), terminés par une ligne `Co-Authored-By:` nommant le modèle auteur.
- TypeScript strict, aucun `any`. Jamais de `try/catch` vide : toute erreur capturée est loggée ou affichée.
- **La clé service (`SUPABASE_SECRET_KEY`, `lib/supabase/service.ts`) n'est utilisée que par `app/api/cron/dodojo-sync/route.ts`** (ADR-09). « Synchroniser maintenant » tourne sous la session (RLS).
- Toute requête de la synchro filtre explicitement l'utilisateur (`cards.user_id` via jointure, `dodojo_connections.user_id`).
- **Aucun token dans un log, une réponse ou une prop.** Les lignes de `list_tasks` loggées sont tronquées à 120 caractères (elles contiennent des titres de tâches).
- Toute fonction exportée d'un module `'use server'` est un endpoint public : seuls `connectDodojo`, `disconnectDodojo` et le nouveau `syncDodojoNow` sont exportés de `lib/dodojo-actions.ts`.
- Les Client Components n'importent aucun module Dodojo serveur (`connection`, `oauth`, `mcp`, `sync`, `sync-events`, `list-tasks` n'est pas concerné car pur) ni `lib/supabase/service.ts`.
- Règles RG-26 exactes : coche seulement (jamais de décoche), ids envoyés par Atrium seulement, feuilles seulement (quête sans sous-étape ou sous-étape), cartes `HAND` seulement, marqueur `[x]` seul pris en compte, archivage et montée de stade normaux, `last_activity_at` et `synced_from_dodojo_at` mis à jour.
- Textes UI exacts : « Synchroniser maintenant » · « {n} élément(s) coché(s) » · « Rien de nouveau dans Dodojo. » · « Synchronisation impossible — réessaie plus tard. » · « {n} élément(s) coché(s) via Dodojo depuis ta dernière visite. » · « Coché via Dodojo ».
- Cron : `0 21 * * *`, route `/api/cron/dodojo-sync`, en-tête `Authorization: Bearer <CRON_SECRET>`.
- Tests de composants : `userEvent` sans fake timers ; avec fake timers, `fireEvent`.

## Review Focus

1. **Une sous-étape cochée dans Dodojo dont la quête parente a d'autres sous-étapes non cochées** : seule la sous-étape est cochée, la quête reste non cochée (RG-07 dérivé). Si c'était la dernière, la quête passe cochée et la carte peut s'archiver. Tests Task 3.
2. **Une quête envoyée sans sous-étape puis découpée** (elle a désormais des sous-étapes) et cochée dans Dodojo : ce n'est plus une feuille, rien n'est coché. Test Task 3.
3. **Cron appelé avec un secret faux, vide, ou sans `CRON_SECRET` configuré** : 401, aucune requête. Tests Task 4.
4. **`localStorage` indisponible** (navigation privée, quota) sur `/exposition` : aucune erreur, aucun toast, aucune célébration. Test Task 6.
5. **Décocher à la main un élément coché via Dodojo** : le badge disparaît (`synced_from_dodojo_at` remis à `null`), et la synchro suivante ne le recoche pas, sauf s'il est toujours `[x]` dans Dodojo **aujourd'hui** (comportement attendu de RG-26, documenté). Tests Task 3.

---

### Task 1: Branche, types et parsing de `list_tasks` (`lib/dodojo/list-tasks.ts`)

**Files:**
- Modify: `types/index.ts`
- Create: `lib/dodojo/list-tasks.ts`
- Test: `lib/dodojo/list-tasks.test.ts`

**Interfaces:**
- Produces:
  - `Quest.synced_from_dodojo_at?: string | null`, idem `QuestStep`
  - `type ListedTask = { id: string; done: boolean; subtask: boolean }`
  - `type ParsedTaskList = { tasks: ListedTask[]; invalidLines: string[] }`
  - `parseListTasks(text: string): ParsedTaskList` (pur)

- [ ] **Step 1: Créer la branche**

```bash
git checkout main && git pull && git checkout -b feat/dodojo-sync-151
```

- [ ] **Step 2: Étendre les types**

Dans `types/index.ts`, ajouter à la fin de `interface Quest` et de `interface QuestStep` (après `dodojo_sent_at`) :

```ts
  /** RG-26 : date à laquelle la synchro Dodojo a coché cet élément (null = jamais, ou décoché depuis). */
  synced_from_dodojo_at?: string | null;
```

- [ ] **Step 3: Écrire les tests (contrat)**

Créer `lib/dodojo/list-tasks.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { parseListTasks } from './list-tasks';

// Sortie reconstruite à l'identique depuis le gabarit de ../TODOGaming/lib/mcp-tools.ts
// (`${indent}${box} ${t.id} — ${t.title}${suffix}`, en-tête `Tâches du … — n active(s) sur m :`).
const REAL_OUTPUT = [
  'Tâches du 2026-10-15 — 3 active(s) sur 5 :',
  '[ ] 3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b — Poser le carrelage · Salle de bain · deadline 17:00',
  '  [x] 7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f — Acheter la colle',
  '  [ ] 1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d — Coller',
  '[x] 9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b — Peindre · Salon',
  '[ ] aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee — Tâche en retard · deadline 08:00 · EN RETARD',
].join('\n');

describe('parseListTasks (contrat list_tasks)', () => {
  it('lit chaque tâche : id, coche, sous-tâche', () => {
    expect(parseListTasks(REAL_OUTPUT)).toEqual({
      tasks: [
        { id: '3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b', done: false, subtask: false },
        { id: '7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f', done: true, subtask: true },
        { id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', done: false, subtask: true },
        { id: '9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b', done: true, subtask: false },
        { id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', done: false, subtask: false },
      ],
      invalidLines: [],
    });
  });

  it('jour vide → aucune tâche, aucune ligne invalide', () => {
    expect(parseListTasks('Aucune tâche pour le 2026-10-15.')).toEqual({ tasks: [], invalidLines: [] });
    expect(parseListTasks('Aucune tâche active pour le 2026-10-15 — tout est déjà fait !')).toEqual({
      tasks: [],
      invalidLines: [],
    });
  });

  it('ligne inattendue → ignorée et remontée comme invalide', () => {
    const text = `${REAL_OUTPUT}\n[~] 3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b — Statut inconnu\nRésumé : bravo`;
    const parsed = parseListTasks(text);
    expect(parsed.tasks).toHaveLength(5);
    expect(parsed.invalidLines).toEqual([
      '[~] 3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b — Statut inconnu',
      'Résumé : bravo',
    ]);
  });

  it('strict : tiret ASCII, id tronqué ou indentation à 4 espaces → invalides', () => {
    const parsed = parseListTasks(
      [
        '[x] 3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b - tiret ASCII',
        '[x] 3f2b9c1e-8a4d — id tronqué',
        '    [x] 3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b — indentation 4',
      ].join('\n')
    );
    expect(parsed.tasks).toEqual([]);
    expect(parsed.invalidLines).toHaveLength(3);
  });

  it('un titre qui contient « — » ou « [x] » ne trompe pas le parsing', () => {
    const parsed = parseListTasks('[ ] 3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b — Lire [x] — puis cocher');
    expect(parsed.tasks).toEqual([{ id: '3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b', done: false, subtask: false }]);
  });

  it('fins de ligne CRLF et lignes vides tolérées', () => {
    const parsed = parseListTasks(REAL_OUTPUT.replaceAll('\n', '\r\n') + '\r\n');
    expect(parsed.tasks).toHaveLength(5);
    expect(parsed.invalidLines).toEqual([]);
  });
});
```

- [ ] **Step 4: Lancer (échec attendu)**

Run: `npx vitest run lib/dodojo/list-tasks.test.ts`
Expected : FAIL, `Failed to resolve import "./list-tasks"`.

- [ ] **Step 5: Implémenter**

Créer `lib/dodojo/list-tasks.ts` :

```ts
// lib/dodojo/list-tasks.ts
// Parsing du TEXTE renvoyé par l'outil MCP list_tasks de Dodojo (RG-26) :
// pas de JSON. Format lu dans ../TODOGaming/lib/mcp-tools.ts le 2026-10-15 :
//   Tâches du AAAA-MM-JJ — n active(s) sur m :
//   [x] <uuid> — titre · deadline HH:MM · EN RETARD
//     [ ] <uuid> — sous-tâche (2 espaces)
// Regex STRICTE sur le début de ligne (indentation, case, uuid, tiret U+2014) :
// le titre et ses suffixes ne sont jamais lus. Module pur.

const TASK_LINE_RE = /^( {2})?\[( |x)\] ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}) — /i;
const HEADER_RE = /^Tâches du \d{4}-\d{2}-\d{2} — \d+ active\(s\) sur \d+ :$/;
const EMPTY_DAY_RE = /^Aucune tâche (?:active )?pour le \d{4}-\d{2}-\d{2}\b/;

export type ListedTask = { id: string; done: boolean; subtask: boolean };
export type ParsedTaskList = { tasks: ListedTask[]; invalidLines: string[] };

export function parseListTasks(text: string): ParsedTaskList {
  const tasks: ListedTask[] = [];
  const invalidLines: string[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (line.trim() === '' || HEADER_RE.test(line) || EMPTY_DAY_RE.test(line)) continue;
    const match = TASK_LINE_RE.exec(line);
    if (!match) {
      invalidLines.push(line);
      continue;
    }
    tasks.push({ id: match[3], done: match[2] === 'x', subtask: match[1] !== undefined });
  }
  return { tasks, invalidLines };
}
```

- [ ] **Step 6: Lancer les tests, tsc, lint**

Run: `npx vitest run lib/dodojo/list-tasks.test.ts && npx tsc --noEmit && npx eslint lib/dodojo types`
Expected : PASS.

- [ ] **Step 7: Commit**

```bash
git add types/index.ts lib/dodojo/list-tasks.ts lib/dodojo/list-tasks.test.ts
git commit -m "feat: parse Dodojo list_tasks text output

Co-Authored-By: <modèle auteur>"
```

---

### Task 2: Durcissement de la connexion (points reportés de la PR a)

**Files:**
- Modify: `lib/dodojo/connection.ts`
- Test: `lib/dodojo/connection.test.ts`

**Interfaces:** inchangées (`getValidAccessToken`, `saveConnection`, `getDodojoStatus`).

Trois changements dans `lib/dodojo/connection.ts` :
- (a) **Une seule ligne de log par processus pour la clé absente** : variable de module `let missingKeyLogged = false;`. `tryLoadKey` ne logge que si elle est à `false`, puis la passe à `true`. La fonction renvoie toujours `null` à chaque appel.
- (b) **Écriture des tokens rafraîchis réessayée une fois** sur erreur base. Extraire l'update conditionnel dans une fonction locale `writeRefreshedTokens()` et l'appeler au plus deux fois tant que `error` est présent. Si le second essai échoue aussi, garder le comportement actuel : log, puis `{ ok: true, accessToken }`.
- (c) **Ligne supprimée pendant un refresh refusé** : dans la branche `invalid`, si la relecture donne `latest.row === null`, renvoyer `{ ok: false, reason: 'absent' }` sans appeler `markReconnect`.

- [ ] **Step 1: Écrire les tests**

Ajouter dans `lib/dodojo/connection.test.ts`, dans le `describe('getValidAccessToken')`, en réutilisant les helpers du fichier (`db`, `row`, `NEW_TOKENS`, `NOW`, `refreshMock`) :

```ts
  it('écriture des tokens en erreur → un second essai, qui réussit', async () => {
    refreshMock.mockResolvedValue({ kind: 'ok', tokens: NEW_TOKENS });
    const { typed, client } = db([
      { data: row({ expiresAt: '2026-10-15T09:00:00.000Z' }), error: null },
      { count: null, error: { message: 'timeout' } },
      { count: 1, error: null },
    ]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: true, accessToken: 'access-2' });
    expect(client._builder.update).toHaveBeenCalledTimes(2);
    expect(client.remaining()).toBe(0);
  });

  it('refus définitif mais ligne supprimée entre-temps (déconnexion) → absent, sans reconnect', async () => {
    refreshMock.mockResolvedValue({ kind: 'invalid' });
    const { typed, client } = db([
      { data: row({ expiresAt: '2026-10-15T09:00:00.000Z' }), error: null },
      { data: null, error: null },
    ]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'absent' });
    expect(client._builder.update).not.toHaveBeenCalled();
  });
```

Adapter le test existant « écriture des nouveaux tokens en erreur → token utilisable pour cet appel » : sa file doit contenir **deux** réponses d'erreur d'écriture, puisque l'écriture est maintenant réessayée une fois.

Dans le `describe` de la clé absente, ajouter :

```ts
  it('clé absente : une seule ligne de log par processus', async () => {
    const errorSpy = vi.mocked(console.error);
    errorSpy.mockClear();
    await getValidAccessToken(db([]).typed, USER, { now: NOW });
    await getValidAccessToken(db([]).typed, USER, { now: NOW });
    const keyLogs = errorSpy.mock.calls.filter(c => String(c[0]).includes('DODOJO_TOKEN_ENC_KEY'));
    expect(keyLogs.length).toBeLessThanOrEqual(1);
  });
```

(La variable de module persiste entre les tests du fichier : un premier log a pu avoir lieu dans un test précédent, d'où `≤ 1`.)

- [ ] **Step 2: Lancer (échec attendu sur les nouveaux tests)**

Run: `npx vitest run lib/dodojo/connection.test.ts`
Expected : FAIL sur « second essai », « ligne supprimée » et le test adapté.

- [ ] **Step 3: Implémenter (a), (b), (c)** dans `lib/dodojo/connection.ts`, avec un commentaire court par changement (« PR c : … »).

- [ ] **Step 4: Lancer les tests, tsc, lint**

Run: `npx vitest run lib/dodojo/connection.test.ts lib/dodojo/mcp.test.ts && npx tsc --noEmit && npx eslint lib/dodojo`
Expected : PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/dodojo/connection.ts lib/dodojo/connection.test.ts
git commit -m "fix: harden Dodojo token refresh writes and key logging

Co-Authored-By: <modèle auteur>"
```

---

### Task 3: Cœur de la synchro (`lib/dodojo/sync.ts`) et décoche manuelle

**Files:**
- Create: `lib/dodojo/sync.ts`
- Test: `lib/dodojo/sync.test.ts`
- Modify: `lib/quest-guards.ts` (type `ServerSupabase`)
- Modify: `lib/actions.ts` (`toggleQuest`, `toggleQuestStep`)
- Test: `lib/actions.test.ts`

**Interfaces:**
- Consumes: `callDodojoTool(db, userId, name, args)` et `type ToolFailure` (`lib/dodojo/mcp.ts`) ; `parseListTasks` (Task 1) ; `syncQuestCompletion(db, questId)`, `maybeArchiveCard(db, cardId)` (renvoie `{ error?; archived? }`), `touchCardActivity(db, cardId)` (`lib/quest-guards.ts`) ; `type DodojoDb` (`lib/dodojo/connection.ts`).
- Produces:
  - `type SyncOutcome = { ok: true; checked: number; archivedCardIds: string[] } | { ok: false; reason: ToolFailure }`
  - `syncUserFromDodojo(db: DodojoDb, userId: string, now?: Date): Promise<SyncOutcome>` (ne lève jamais)
  - `ServerSupabase` devient `SupabaseClient` (`@supabase/supabase-js`), pour accepter le client service ; le client de session (`@supabase/ssr`) lui reste assignable (vérifié en PR a).

Ordre des requêtes Supabase de `syncUserFromDodojo` (file du mock), si des ids `[x]` existent :
1. lecture des **quêtes** candidates ;
2. un `update` par quête feuille ;
3. lecture des **sous-étapes** candidates ;
4. un `update` par sous-étape ;
5. pour chaque quête parente touchée, `syncQuestCompletion` : 1 lecture plus éventuellement 1 update ;
6. pour chaque carte touchée, `maybeArchiveCard` : 2 comptes plus éventuellement 1 update, puis `touchCardActivity` (1 update) ;
7. `update` de `dodojo_connections.last_synced_at`.

Sans id `[x]`, seule l'étape 7 a lieu. Pour garder des tests lisibles, **moquer `@/lib/quest-guards`** (`syncQuestCompletion`, `maybeArchiveCard`, `touchCardActivity`) dans `sync.test.ts` : la file Supabase ne contient alors que les étapes 1 à 4 et 7.

- [ ] **Step 1: Élargir `ServerSupabase`**

Dans `lib/quest-guards.ts`, remplacer :

```ts
import type { createClient } from '@/lib/supabase/server';
…
export type ServerSupabase = Awaited<ReturnType<typeof createClient>>;
```

par :

```ts
import type { SupabaseClient } from '@supabase/supabase-js';
…
// Client de session (@supabase/ssr) ou client service (cron Dodojo, RG-26) :
// les deux sont des SupabaseClient.
export type ServerSupabase = SupabaseClient;
```

Si `import type { createClient }` sert encore ailleurs dans le fichier, le garder. Lancer `npx tsc --noEmit` : aucun appelant ne doit casser.

- [ ] **Step 2: Écrire les tests de la synchro**

Créer `lib/dodojo/sync.test.ts` :

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { makeSupabase, type QueryResult } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/dodojo/mcp', () => ({ callDodojoTool: vi.fn() }));
vi.mock('@/lib/quest-guards', () => ({
  syncQuestCompletion: vi.fn(async () => ({})),
  maybeArchiveCard: vi.fn(async () => ({})),
  touchCardActivity: vi.fn(async () => {}),
}));

import { callDodojoTool } from '@/lib/dodojo/mcp';
import { maybeArchiveCard, syncQuestCompletion, touchCardActivity } from '@/lib/quest-guards';
import { syncUserFromDodojo } from './sync';

const USER = 'user-1';
const NOW = new Date('2026-10-15T21:00:00.000Z');
const T_QUEST = '3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b';
const T_STEP = '7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f';
const T_OPEN = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const listMock = vi.mocked(callDodojoTool);

function listing(lines: string[]): { ok: true; text: string } {
  return { ok: true, text: ['Tâches du 2026-10-15 — 1 active(s) sur 3 :', ...lines].join('\n') };
}

function run(responses: QueryResult[]) {
  const client = makeSupabase({ responses });
  return { client, promise: syncUserFromDodojo(client as unknown as SupabaseClient, USER, NOW) };
}

const OK_WRITE: QueryResult = { count: 1, error: null };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('syncUserFromDodojo', () => {
  it('appelle list_tasks(today, include_completed) pour cet utilisateur', async () => {
    listMock.mockResolvedValue(listing([]));
    const { client, promise } = run([OK_WRITE]);
    await expect(promise).resolves.toEqual({ ok: true, checked: 0, archivedCardIds: [] });
    expect(listMock).toHaveBeenCalledWith(client, USER, 'list_tasks', { day: 'today', include_completed: true });
  });

  it('connexion à reconnecter → raison propagée, aucune écriture', async () => {
    listMock.mockResolvedValue({ ok: false, reason: 'reconnect' });
    const { client, promise } = run([]);
    await expect(promise).resolves.toEqual({ ok: false, reason: 'reconnect' });
    expect(client.from).not.toHaveBeenCalled();
  });

  it('coche une quête feuille et une sous-étape, ignore [ ] et les non-feuilles', async () => {
    listMock.mockResolvedValue(
      listing([`[x] ${T_QUEST} — Peindre · Salon`, `  [x] ${T_STEP} — Acheter la colle`, `  [ ] ${T_OPEN} — Coller`])
    );
    const { client, promise } = run([
      // 1. quêtes candidates : une feuille, une quête découpée depuis (non feuille)
      {
        data: [
          { id: 'q-leaf', card_id: 'card-1', quest_steps: [] },
          { id: 'q-split', card_id: 'card-2', quest_steps: [{ id: 's-x' }] },
        ],
        error: null,
      },
      OK_WRITE, // 2. update q-leaf
      // 3. sous-étapes candidates
      { data: [{ id: 's-1', quest_id: 'q-parent', quests: { card_id: 'card-3' } }], error: null },
      OK_WRITE, // 4. update s-1
      OK_WRITE, // 7. last_synced_at
    ]);

    await expect(promise).resolves.toEqual({ ok: true, checked: 2, archivedCardIds: [] });

    // Seuls les ids [x] sont cherchés, avec le filtre utilisateur et HAND.
    const inCalls = client._builder.in.mock.calls;
    expect(inCalls[0]).toEqual(['dodojo_task_id', [T_QUEST, T_STEP]]);
    expect(client._builder.eq).toHaveBeenCalledWith('cards.user_id', USER);
    expect(client._builder.eq).toHaveBeenCalledWith('cards.status', 'HAND');
    expect(client._builder.eq).toHaveBeenCalledWith('quests.cards.user_id', USER);
    expect(client._builder.eq).toHaveBeenCalledWith('quests.cards.status', 'HAND');
    expect(client._builder.eq).toHaveBeenCalledWith('is_completed', false);

    // Coche seulement, horodatée.
    const updates = client._builder.update.mock.calls.map(c => c[0]);
    expect(updates[0]).toEqual({ is_completed: true, synced_from_dodojo_at: NOW.toISOString() });
    expect(updates[1]).toEqual({ is_completed: true, synced_from_dodojo_at: NOW.toISOString() });
    expect(updates[2]).toEqual({ last_synced_at: NOW.toISOString() });
    expect(client._builder.update).toHaveBeenCalledTimes(3);

    // RG-07, archivage, RG-22.
    expect(syncQuestCompletion).toHaveBeenCalledWith(client, 'q-parent');
    expect(vi.mocked(maybeArchiveCard).mock.calls.map(c => c[1]).sort()).toEqual(['card-1', 'card-3']);
    expect(vi.mocked(touchCardActivity).mock.calls.map(c => c[1]).sort()).toEqual(['card-1', 'card-3']);
  });

  it('élément déjà coché entre-temps (count 0) → non compté, carte non touchée', async () => {
    listMock.mockResolvedValue(listing([`[x] ${T_QUEST} — Peindre`]));
    const { promise } = run([
      { data: [{ id: 'q-leaf', card_id: 'card-1', quest_steps: [] }], error: null },
      { count: 0, error: null },
      { data: [], error: null },
      OK_WRITE,
    ]);
    await expect(promise).resolves.toEqual({ ok: true, checked: 0, archivedCardIds: [] });
    expect(maybeArchiveCard).not.toHaveBeenCalled();
  });

  it('carte archivée par la synchro → remontée', async () => {
    listMock.mockResolvedValue(listing([`[x] ${T_QUEST} — Peindre`]));
    vi.mocked(maybeArchiveCard).mockResolvedValueOnce({ archived: true });
    const { promise } = run([
      { data: [{ id: 'q-leaf', card_id: 'card-1', quest_steps: [] }], error: null },
      OK_WRITE,
      { data: [], error: null },
      OK_WRITE,
    ]);
    await expect(promise).resolves.toEqual({ ok: true, checked: 1, archivedCardIds: ['card-1'] });
  });

  it('lignes invalides loggées (tronquées), le reste est traité', async () => {
    listMock.mockResolvedValue(listing(['ligne inattendue '.repeat(20)]));
    const { promise } = run([OK_WRITE]);
    await expect(promise).resolves.toEqual({ ok: true, checked: 0, archivedCardIds: [] });
    const warned = vi.mocked(console.warn).mock.calls.flat().join(' ');
    expect(warned).toContain('list_tasks');
    expect(warned.length).toBeLessThan(250);
  });

  it('lecture des quêtes en erreur → unavailable, sans écriture', async () => {
    listMock.mockResolvedValue(listing([`[x] ${T_QUEST} — Peindre`]));
    const { client, promise } = run([{ data: null, error: { message: 'down' } }]);
    await expect(promise).resolves.toEqual({ ok: false, reason: 'unavailable' });
    expect(client._builder.update).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 3: Lancer (échec attendu)**

Run: `npx vitest run lib/dodojo/sync.test.ts`
Expected : FAIL, `Failed to resolve import "./sync"`.

- [ ] **Step 4: Implémenter**

Créer `lib/dodojo/sync.ts` :

```ts
// lib/dodojo/sync.ts
// Synchro retour Dodojo → Atrium (RG-26). Même code pour le cron (client
// SERVICE, sans RLS) et « Synchroniser maintenant » (client de session) :
// chaque requête filtre donc explicitement l'utilisateur via la carte.
// Règles : coche seulement ; ids envoyés par Atrium ; feuilles seulement
// (quête sans sous-étape, sous-étape) ; cartes HAND ; [x] seul compte.
// Module ORDINAIRE, serveur uniquement : jamais 'use server'.

import { callDodojoTool, type ToolFailure } from '@/lib/dodojo/mcp';
import { parseListTasks } from '@/lib/dodojo/list-tasks';
import { maybeArchiveCard, syncQuestCompletion, touchCardActivity } from '@/lib/quest-guards';
import type { DodojoDb } from '@/lib/dodojo/connection';

export type SyncOutcome = { ok: true; checked: number; archivedCardIds: string[] } | { ok: false; reason: ToolFailure };

type QuestCandidate = { id: string; card_id: string; quest_steps: { id: string }[] | null };
type StepCandidate = { id: string; quest_id: string; quests: { card_id: string } };

export async function syncUserFromDodojo(db: DodojoDb, userId: string, now: Date = new Date()): Promise<SyncOutcome> {
  const listed = await callDodojoTool(db, userId, 'list_tasks', { day: 'today', include_completed: true });
  if (!listed.ok) return { ok: false, reason: listed.reason };

  const { tasks, invalidLines } = parseListTasks(listed.text);
  if (invalidLines.length > 0) {
    console.warn('[dodojo/sync] lignes list_tasks ignorées', invalidLines.length, invalidLines[0].slice(0, 120));
  }
  const doneIds = [...new Set(tasks.filter(task => task.done).map(task => task.id))];
  const stamp = now.toISOString();
  const touchedCards = new Set<string>();
  const parentQuests = new Set<string>();
  let checked = 0;

  if (doneIds.length > 0) {
    const { data: quests, error: questsError } = await db
      .from('quests')
      .select('id, card_id, quest_steps(id), cards!inner(user_id, status)')
      .in('dodojo_task_id', doneIds)
      .eq('is_completed', false)
      .eq('cards.user_id', userId)
      .eq('cards.status', 'HAND');
    if (questsError) {
      console.error('[dodojo/sync] lecture des quêtes', questsError.message);
      return { ok: false, reason: 'unavailable' };
    }
    for (const quest of (quests ?? []) as QuestCandidate[]) {
      // Feuille seulement : une quête découpée depuis l'envoi se coche via ses sous-étapes.
      if ((quest.quest_steps ?? []).length > 0) continue;
      const { count, error } = await db
        .from('quests')
        .update({ is_completed: true, synced_from_dodojo_at: stamp }, { count: 'exact' })
        .eq('id', quest.id)
        .eq('is_completed', false);
      if (error) {
        console.error('[dodojo/sync] coche de quête', error.message);
        continue;
      }
      if (count) {
        checked += 1;
        touchedCards.add(quest.card_id);
      }
    }

    const { data: steps, error: stepsError } = await db
      .from('quest_steps')
      .select('id, quest_id, quests!inner(card_id, cards!inner(user_id, status))')
      .in('dodojo_task_id', doneIds)
      .eq('is_completed', false)
      .eq('quests.cards.user_id', userId)
      .eq('quests.cards.status', 'HAND');
    if (stepsError) {
      console.error('[dodojo/sync] lecture des sous-étapes', stepsError.message);
      return { ok: false, reason: 'unavailable' };
    }
    for (const step of (steps ?? []) as StepCandidate[]) {
      const { count, error } = await db
        .from('quest_steps')
        .update({ is_completed: true, synced_from_dodojo_at: stamp }, { count: 'exact' })
        .eq('id', step.id)
        .eq('is_completed', false);
      if (error) {
        console.error('[dodojo/sync] coche de sous-étape', error.message);
        continue;
      }
      if (count) {
        checked += 1;
        parentQuests.add(step.quest_id);
        touchedCards.add(step.quests.card_id);
      }
    }
  }

  // RG-07 : la quête parente se déduit de ses sous-étapes.
  for (const questId of parentQuests) {
    const result = await syncQuestCompletion(db, questId);
    if (result.error) console.error('[dodojo/sync] recalcul de quête', questId);
  }
  const archivedCardIds: string[] = [];
  for (const cardId of touchedCards) {
    const archive = await maybeArchiveCard(db, cardId);
    if (archive.error) console.error('[dodojo/sync] archivage', cardId);
    if (archive.archived) archivedCardIds.push(cardId);
    await touchCardActivity(db, cardId);
  }

  const { error: stampError } = await db
    .from('dodojo_connections')
    .update({ last_synced_at: stamp })
    .eq('user_id', userId);
  if (stampError) console.error('[dodojo/sync] last_synced_at', stampError.message);

  return { ok: true, checked, archivedCardIds };
}
```

- [ ] **Step 5: Décoche manuelle → `synced_from_dodojo_at` à `null`**

Dans `lib/actions.ts`, dans `toggleQuest` puis dans `toggleQuestStep`, remplacer `.update({ is_completed: completed })` par :

```ts
    // RG-26 : décocher à la main retire la trace « Coché via Dodojo ».
    .update(completed ? { is_completed: true } : { is_completed: false, synced_from_dodojo_at: null })
```

Dans `lib/actions.test.ts`, mettre à jour les assertions de décoche (`toHaveBeenCalledWith({ is_completed: false })`) en `toHaveBeenCalledWith({ is_completed: false, synced_from_dodojo_at: null })`, et ajouter un test de décoche de sous-étape qui vérifie le même payload, sur le modèle des tests existants de `toggleQuestStep`.

- [ ] **Step 6: Lancer les tests, tsc, lint**

Run: `npx vitest run lib/dodojo/sync.test.ts lib/actions.test.ts lib/quest-guards.test.ts && npx tsc --noEmit && npx eslint lib`
Expected : PASS.

- [ ] **Step 7: Commit**

```bash
git add lib/dodojo/sync.ts lib/dodojo/sync.test.ts lib/quest-guards.ts lib/actions.ts lib/actions.test.ts
git commit -m "feat: sync Dodojo checks back to Atrium leaves

Co-Authored-By: <modèle auteur>"
```

---

### Task 4: Route cron, clé service et garde de session

**Files:**
- Create: `lib/cron-auth.ts`, `lib/cron-auth.test.ts`
- Create: `lib/supabase/service.ts`
- Create: `app/api/cron/dodojo-sync/route.ts`, `app/api/cron/dodojo-sync/route.test.ts`
- Create: `lib/__tests__/service-key-usage.test.ts`
- Create: `vercel.json`
- Modify: `lib/auth-guard.ts`, `lib/auth-guard.test.ts`
- Modify: `.env.example`

**Interfaces:**
- Consumes: `syncUserFromDodojo(db, userId, now?)` (Task 3).
- Produces: `isAuthorizedCron(authorization: string | null, secret: string | undefined): boolean` ; `createServiceClient(): SupabaseClient` ; `GET /api/cron/dodojo-sync` → `200 { users, synced, checked, failed, skipped }` ou `401 { error: 'unauthorized' }` ou `500 { error: 'connections' }`.

- [ ] **Step 1: Tests de `isAuthorizedCron`**

Créer `lib/cron-auth.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { isAuthorizedCron } from './cron-auth';

describe('isAuthorizedCron', () => {
  it('Bearer + secret exact → autorisé', () => {
    expect(isAuthorizedCron('Bearer s3cret-value', 's3cret-value')).toBe(true);
  });
  it.each([
    ['en-tête absent', null, 's3cret-value'],
    ['secret faux', 'Bearer wrong', 's3cret-value'],
    ['préfixe absent', 's3cret-value', 's3cret-value'],
    ['casse du schéma', 'bearer s3cret-value', 's3cret-value'],
    ['secret non configuré', 'Bearer ', undefined],
    ['secret vide', 'Bearer ', ''],
  ])('%s → refusé', (_label, header, secret) => {
    expect(isAuthorizedCron(header, secret)).toBe(false);
  });
});
```

- [ ] **Step 2: Implémenter `lib/cron-auth.ts`**

```ts
// lib/cron-auth.ts
// Garde des routes cron Vercel (ADR-09) : Vercel envoie
// `Authorization: Bearer <CRON_SECRET>`. Comparaison en temps constant sur les
// SHA-256 des deux chaînes (longueurs égales, aucune fuite de longueur).
// Secret absent ou vide → tout est refusé (fail-closed).

import { createHash, timingSafeEqual } from 'node:crypto';

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

export function isAuthorizedCron(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || !authorization) return false;
  return timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`));
}
```

Run: `npx vitest run lib/cron-auth.test.ts` → PASS.

- [ ] **Step 3: Client service**

Créer `lib/supabase/service.ts` :

```ts
// lib/supabase/service.ts
// Client Supabase SERVICE (SUPABASE_SECRET_KEY, contourne RLS). ADR-09 : seul
// app/api/cron/dodojo-sync/route.ts a le droit de l'importer — vérifié par
// lib/__tests__/service-key-usage.test.ts. Toute requête faite avec ce client
// filtre explicitement l'utilisateur.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export function createServiceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY manquants');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
```

- [ ] **Step 4: Test d'architecture**

Créer `lib/__tests__/service-key-usage.test.ts` :

```ts
// ADR-09 : la clé service n'est utilisée que par la route cron Dodojo.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const SCANNED = ['app', 'lib', 'components'];
const ALLOWED = new Set(['app/api/cron/dodojo-sync/route.ts', 'lib/supabase/service.ts']);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && !path.includes(`${sep}__tests__${sep}`) ? [path] : [];
  });
}

describe('clé service limitée au cron Dodojo (ADR-09)', () => {
  it('seuls la route cron et le module service touchent la clé service', () => {
    const offenders = SCANNED.flatMap(dir => sourceFiles(join(ROOT, dir)))
      .filter(path => {
        const source = readFileSync(path, 'utf8');
        return source.includes('@/lib/supabase/service') || source.includes('SUPABASE_SECRET_KEY');
      })
      .map(path => relative(ROOT, path).split(sep).join('/'))
      .filter(path => !ALLOWED.has(path));
    expect(offenders).toEqual([]);
  });
});
```

- [ ] **Step 5: Exempter la route de la garde de session**

Dans `lib/auth-guard.ts`, ajouter à `PUBLIC_PATHS`, avec un commentaire :

```ts
  // Cron Vercel (RG-26, ADR-09) : appelé sans session, protégé par CRON_SECRET
  // dans la route elle-même (401 sans en-tête valide).
  '/api/cron/dodojo-sync',
```

Dans `lib/auth-guard.test.ts`, ajouter dans le style du fichier : `guardDecision('/api/cron/dodojo-sync', false)` → `'allow'`, et `guardDecision('/api/cron/autre', false)` → `'unauthorized'`.

- [ ] **Step 6: Tests de la route**

Créer `app/api/cron/dodojo-sync/route.test.ts` :

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { makeSupabase } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }));
vi.mock('@/lib/dodojo/sync', () => ({ syncUserFromDodojo: vi.fn() }));

import { GET } from './route';
import { createServiceClient } from '@/lib/supabase/service';
import { syncUserFromDodojo } from '@/lib/dodojo/sync';

const URL = 'https://atrium-lime.vercel.app/api/cron/dodojo-sync';
const ORIGINAL = process.env.CRON_SECRET;

function request(authorization?: string): NextRequest {
  return new NextRequest(URL, { headers: authorization ? { authorization } : {} });
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = 'cron-secret-value';
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = ORIGINAL;
  vi.restoreAllMocks();
});

describe('GET /api/cron/dodojo-sync', () => {
  it('sans secret valide → 401, aucune requête', async () => {
    for (const header of [undefined, 'Bearer wrong']) {
      const res = await GET(request(header));
      expect(res.status).toBe(401);
    }
    expect(createServiceClient).not.toHaveBeenCalled();
  });

  it('CRON_SECRET non configuré → 401 même avec un en-tête', async () => {
    delete process.env.CRON_SECRET;
    const res = await GET(request('Bearer '));
    expect(res.status).toBe(401);
  });

  it('synchronise chaque connexion connectée avec le client service et résume', async () => {
    const client = makeSupabase({ responses: [{ data: [{ user_id: 'u1' }, { user_id: 'u2' }, { user_id: 'u3' }], error: null }] });
    vi.mocked(createServiceClient).mockReturnValue(client as unknown as ReturnType<typeof createServiceClient>);
    vi.mocked(syncUserFromDodojo)
      .mockResolvedValueOnce({ ok: true, checked: 2, archivedCardIds: [] })
      .mockResolvedValueOnce({ ok: false, reason: 'reconnect' })
      .mockRejectedValueOnce(new Error('boom'));

    const res = await GET(request('Bearer cron-secret-value'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ users: 3, synced: 1, checked: 2, failed: 2, skipped: 0 });
    expect(client.from).toHaveBeenCalledWith('dodojo_connections');
    expect(client._builder.eq).toHaveBeenCalledWith('status', 'connected');
    expect(vi.mocked(syncUserFromDodojo).mock.calls.map(c => c[1])).toEqual(['u1', 'u2', 'u3']);
    expect(vi.mocked(syncUserFromDodojo).mock.calls[0][0]).toBe(client);
  });

  it('lecture des connexions en erreur → 500', async () => {
    const client = makeSupabase({ responses: [{ data: null, error: { message: 'down' } }] });
    vi.mocked(createServiceClient).mockReturnValue(client as unknown as ReturnType<typeof createServiceClient>);
    const res = await GET(request('Bearer cron-secret-value'));
    expect(res.status).toBe(500);
  });
});
```

- [ ] **Step 7: Implémenter la route**

Créer `app/api/cron/dodojo-sync/route.ts` :

```ts
// app/api/cron/dodojo-sync/route.ts
// Synchro retour Dodojo nocturne (RG-26, ADR-09) : cron Vercel `0 21 * * *`
// (vercel.json). Exemptée de la garde de session (PUBLIC_PATHS), protégée par
// CRON_SECRET (comparaison en temps constant). SEULE route autorisée à utiliser
// la clé service (test d'architecture lib/__tests__/service-key-usage.test.ts).

import { NextResponse, type NextRequest } from 'next/server';
import { isAuthorizedCron } from '@/lib/cron-auth';
import { createServiceClient } from '@/lib/supabase/service';
import { syncUserFromDodojo } from '@/lib/dodojo/sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
// Marge sous maxDuration : on ne lance plus de nouvel utilisateur au-delà.
const BUDGET_MS = 240_000;

export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const db = createServiceClient();
  const { data, error } = await db.from('dodojo_connections').select('user_id').eq('status', 'connected');
  if (error) {
    console.error('[cron/dodojo-sync] lecture des connexions', error.message);
    return NextResponse.json({ error: 'connections' }, { status: 500 });
  }

  const userIds = ((data ?? []) as { user_id: string }[]).map(row => row.user_id);
  const started = Date.now();
  const summary = { users: userIds.length, synced: 0, checked: 0, failed: 0, skipped: 0 };

  for (const userId of userIds) {
    if (Date.now() - started > BUDGET_MS) {
      summary.skipped += 1;
      continue;
    }
    try {
      const outcome = await syncUserFromDodojo(db, userId);
      if (outcome.ok) {
        summary.synced += 1;
        summary.checked += outcome.checked;
      } else {
        summary.failed += 1;
        console.error('[cron/dodojo-sync] synchro refusée', outcome.reason);
      }
    } catch (syncError) {
      summary.failed += 1;
      console.error('[cron/dodojo-sync] synchro en erreur', syncError instanceof Error ? syncError.message : syncError);
    }
  }

  return NextResponse.json(summary);
}
```

- [ ] **Step 8: `vercel.json` et `.env.example`**

Créer `vercel.json` :

```json
{
  "crons": [{ "path": "/api/cron/dodojo-sync", "schedule": "0 21 * * *" }]
}
```

Ajouter en fin de `.env.example`, après le bloc Dodojo :

```
# CRON_SECRET : secret partagé avec Vercel Cron (RG-26, ADR-09). Vercel l'envoie
# en `Authorization: Bearer <CRON_SECRET>` à /api/cron/dodojo-sync ; sans lui,
# la route répond 401. Valeur aléatoire longue (ex. openssl rand -hex 32).
CRON_SECRET=
```

- [ ] **Step 9: Lancer les tests, tsc, lint**

Run: `npx vitest run lib/cron-auth.test.ts lib/auth-guard.test.ts app/api/cron/dodojo-sync/route.test.ts lib/__tests__/service-key-usage.test.ts && npx tsc --noEmit && npm run lint`
Expected : PASS.

- [ ] **Step 10: Commit**

```bash
git add lib/cron-auth.ts lib/cron-auth.test.ts lib/supabase/service.ts app/api/cron/dodojo-sync/route.ts app/api/cron/dodojo-sync/route.test.ts lib/__tests__/service-key-usage.test.ts vercel.json lib/auth-guard.ts lib/auth-guard.test.ts .env.example
git commit -m "feat: nightly Dodojo sync cron with service key confined to it

Co-Authored-By: <modèle auteur>"
```

---

### Task 5: « Synchroniser maintenant » sur `/profil`

**Files:**
- Modify: `lib/dodojo/shared.ts` (textes)
- Modify: `lib/dodojo-actions.ts` (Server Action `syncDodojoNow`)
- Test: `lib/dodojo-actions.test.ts`
- Modify: `components/profil/DodojoClient.tsx`
- Test: `components/profil/DodojoClient.test.tsx`

**Interfaces:**
- Consumes: `syncUserFromDodojo` (Task 3) ; `getUserOrError`.
- Produces: `syncDodojoNow(): Promise<{ message: string; ok: boolean }>` ; nouvelles clés `DODOJO_MESSAGES.syncNow`, `syncChecked(n)`, `syncNothing`, `syncFailed`, `syncedViaDodojo`, `returnToast(n)`, `archivedOne(label)`, `archivedMany(k)`.

- [ ] **Step 1: Textes** — ajouter à `DODOJO_MESSAGES` (`lib/dodojo/shared.ts`) :

```ts
  syncNow: 'Synchroniser maintenant',
  syncChecked: (count: number) => `${count} élément(s) coché(s)`,
  syncNothing: 'Rien de nouveau dans Dodojo.',
  syncFailed: 'Synchronisation impossible — réessaie plus tard.',
  syncedViaDodojo: 'Coché via Dodojo',
  returnToast: (count: number) => `${count} élément(s) coché(s) via Dodojo depuis ta dernière visite.`,
  archivedOne: (label: string) => `« ${label} » a rejoint le Panthéon.`,
  archivedMany: (count: number) => `${count} cartes ont rejoint le Panthéon.`,
```

- [ ] **Step 2: Tests de l'action** — dans `lib/dodojo-actions.test.ts`, ajouter `vi.mock('@/lib/dodojo/sync', () => ({ syncUserFromDodojo: vi.fn() }))` en tête, importer `syncDodojoNow` et `syncUserFromDodojo`, puis :

```ts
describe('syncDodojoNow', () => {
  it('sous la session : n coché(s), revalidation Exposition et profil', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    vi.mocked(syncUserFromDodojo).mockResolvedValue({ ok: true, checked: 3, archivedCardIds: [] });
    await expect(syncDodojoNow()).resolves.toEqual({ ok: true, message: '3 élément(s) coché(s)' });
    expect(syncUserFromDodojo).toHaveBeenCalledWith(client, 'user-1');
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
    expect(revalidatePath).toHaveBeenCalledWith('/profil');
  });

  it('rien de nouveau', async () => {
    useSupabase(makeSupabase({ user: USER }));
    vi.mocked(syncUserFromDodojo).mockResolvedValue({ ok: true, checked: 0, archivedCardIds: [] });
    await expect(syncDodojoNow()).resolves.toEqual({ ok: true, message: 'Rien de nouveau dans Dodojo.' });
  });

  it('connexion expirée → message et profil revalidé', async () => {
    useSupabase(makeSupabase({ user: USER }));
    vi.mocked(syncUserFromDodojo).mockResolvedValue({ ok: false, reason: 'reconnect' });
    await expect(syncDodojoNow()).resolves.toEqual({ ok: false, message: 'Connexion Dodojo expirée.' });
    expect(revalidatePath).toHaveBeenCalledWith('/profil');
  });

  it('échec passager ou exception → message générique', async () => {
    useSupabase(makeSupabase({ user: USER }));
    vi.mocked(syncUserFromDodojo).mockResolvedValueOnce({ ok: false, reason: 'unavailable' });
    await expect(syncDodojoNow()).resolves.toEqual({ ok: false, message: 'Synchronisation impossible — réessaie plus tard.' });
    vi.mocked(syncUserFromDodojo).mockRejectedValueOnce(new Error('boom'));
    await expect(syncDodojoNow()).resolves.toEqual({ ok: false, message: 'Synchronisation impossible — réessaie plus tard.' });
  });

  it('sans session → Non authentifié, aucune synchro', async () => {
    useSupabase(makeSupabase({ user: null }));
    await expect(syncDodojoNow()).resolves.toEqual({ ok: false, message: 'Non authentifié' });
    expect(syncUserFromDodojo).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 3: Implémenter `syncDodojoNow`** — dans `lib/dodojo-actions.ts`, importer `syncUserFromDodojo` depuis `@/lib/dodojo/sync`, puis ajouter :

```ts
// RG-26 : même code que le cron, sous la session (RLS normale, jamais la clé service).
export async function syncDodojoNow(): Promise<{ ok: boolean; message: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error !== undefined) return { ok: false, message: auth.error };

  let outcome: Awaited<ReturnType<typeof syncUserFromDodojo>>;
  try {
    outcome = await syncUserFromDodojo(supabase, auth.userId);
  } catch (error) {
    console.error('[syncDodojoNow]', error instanceof Error ? error.message : error);
    return { ok: false, message: DODOJO_MESSAGES.syncFailed };
  }
  if (!outcome.ok) {
    if (outcome.reason === 'reconnect' || outcome.reason === 'absent') {
      revalidatePath('/profil');
      return { ok: false, message: outcome.reason === 'reconnect' ? DODOJO_MESSAGES.reconnectNeeded : DODOJO_MESSAGES.notConnected };
    }
    return { ok: false, message: DODOJO_MESSAGES.syncFailed };
  }
  revalidatePath('/exposition');
  revalidatePath('/profil');
  return { ok: true, message: outcome.checked > 0 ? DODOJO_MESSAGES.syncChecked(outcome.checked) : DODOJO_MESSAGES.syncNothing };
}
```

(Utiliser la même forme de garde `auth.error` que le reste du fichier ; `!== undefined` si `tsc` refuse la forme courte.)

- [ ] **Step 4: Bouton dans `DodojoClient`** — dans `components/profil/DodojoClient.tsx`, importer `syncDodojoNow`, ajouter un état `const [syncMessage, setSyncMessage] = useState<string | null>(null);` et, dans l'état `connected`, avant « Déconnecter » :

```tsx
          <button type="button" onClick={syncNow} disabled={isPending} className={PRIMARY_BUTTON}>
            {DODOJO_MESSAGES.syncNow}
          </button>
```

avec :

```tsx
  function syncNow() {
    setError(null);
    setSyncMessage(null);
    startTransition(async () => {
      try {
        const result = await syncDodojoNow();
        if (result.ok) setSyncMessage(result.message);
        else setError(result.message);
      } catch (syncError) {
        console.error('[DodojoClient] synchro', syncError instanceof Error ? syncError.message : syncError);
        setError(DODOJO_MESSAGES.syncFailed);
      }
    });
  }
```

et le rendu du message de succès après les états : `{syncMessage && <p role="status" className="text-sm text-ink">{syncMessage}</p>}`. Mettre « Déconnecter » en bouton secondaire juste après.

- [ ] **Step 5: Tests du composant** — dans `components/profil/DodojoClient.test.tsx`, ajouter `syncDodojoNow: vi.fn()` au mock de `@/lib/dodojo-actions`, puis :

```tsx
describe('DodojoClient — Synchroniser maintenant', () => {
  it('connecté : bouton présent, message de résultat en role=status', async () => {
    vi.mocked(syncDodojoNow).mockResolvedValue({ ok: true, message: '2 élément(s) coché(s)' });
    render(<DodojoClient status="connected" oauthError={false} dodojoUrl={URL_DODOJO} />);
    await userEvent.click(screen.getByRole('button', { name: 'Synchroniser maintenant' }));
    expect(await screen.findByRole('status')).toHaveTextContent('2 élément(s) coché(s)');
  });

  it('échec → alerte', async () => {
    vi.mocked(syncDodojoNow).mockResolvedValue({ ok: false, message: 'Synchronisation impossible — réessaie plus tard.' });
    render(<DodojoClient status="connected" oauthError={false} dodojoUrl={URL_DODOJO} />);
    await userEvent.click(screen.getByRole('button', { name: 'Synchroniser maintenant' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Synchronisation impossible — réessaie plus tard.');
  });

  it('absent ou à reconnecter : pas de bouton', () => {
    render(<DodojoClient status="absent" oauthError={false} dodojoUrl={URL_DODOJO} />);
    expect(screen.queryByRole('button', { name: 'Synchroniser maintenant' })).not.toBeInTheDocument();
  });
});
```

(Importer `syncDodojoNow` depuis `@/lib/dodojo-actions` dans le fichier de test.)

- [ ] **Step 6: Lancer, tsc, lint**

Run: `npx vitest run lib/dodojo-actions.test.ts components/profil/DodojoClient.test.tsx && npx tsc --noEmit && npm run lint`
Expected : PASS.

- [ ] **Step 7: Commit**

```bash
git add lib/dodojo/shared.ts lib/dodojo-actions.ts lib/dodojo-actions.test.ts components/profil/DodojoClient.tsx components/profil/DodojoClient.test.tsx
git commit -m "feat: sync Dodojo on demand from the profile page

Co-Authored-By: <modèle auteur>"
```

---

### Task 6: Retour sur `/exposition` (toast, célébration rejouée) et badge « Coché via Dodojo »

**Files:**
- Create: `lib/dodojo/return.ts`, `lib/dodojo/return.test.ts` (pur, client)
- Create: `lib/dodojo/sync-events.ts`, `lib/dodojo/sync-events.test.ts` (serveur)
- Create: `components/card/useDodojoReturn.ts`, `components/card/useDodojoReturn.test.ts`
- Modify: `components/card/useExpositionChecks.ts` (exposer `celebrate`)
- Modify: `components/card/ExpositionClient.tsx` (prop `syncEvents`, branchement du hook)
- Modify: `app/exposition/page.tsx` (lecture des événements)
- Modify: `components/card/CardInspector.tsx` (badge « Coché via Dodojo »)
- Test: `components/card/CardInspector.test.tsx`

**Interfaces:**
- Consumes: `DODOJO_MESSAGES.returnToast/archivedOne/archivedMany/syncedViaDodojo` (Task 5) ; `getStage`, `isStageRise` (`lib/card-evolution.ts`, `lib/quest-edit.ts`) ; `projectLabel` (`lib/next-quests.ts`) ; `celebrate(cardId, kind)` interne à `useExpositionChecks` ; `useToast`.
- Produces:
  - `type SyncEvent = { syncedAt: string; cardId: string; cardLabel: string; archived: boolean }` (`lib/dodojo/return.ts`)
  - `LAST_VISIT_KEY = 'atrium:exposition:lastVisit'`, `SEEN_STAGES_KEY = 'atrium:exposition:seenStages'`
  - `syncReturnMessage(events: SyncEvent[], lastVisit: string | null): string | null`
  - `parseSeenStages(raw: string | null): Record<string, CardStage>`
  - `stageRises(seen: Record<string, CardStage>, current: Record<string, CardStage>): string[]`
  - `getRecentSyncEvents(db: SupabaseClient, sinceIso: string): Promise<SyncEvent[]>` (ne lève jamais, `[]` sur erreur)
  - `useDodojoReturn(args: { stages: Record<string, CardStage>; events: SyncEvent[]; celebrate: (cardId: string) => void; showToast: (message: string) => void }): void`
  - `useExpositionChecks` renvoie aussi `celebrate`.

- [ ] **Step 1: Logique pure et ses tests**

Créer `lib/dodojo/return.ts` :

```ts
// lib/dodojo/return.ts
// Retour sur l'Exposition après une synchro Dodojo (RG-26) : toast « depuis ta
// dernière visite » et célébration de stade rejouée. Pur, importable côté client.

import { isStageRise } from '@/lib/quest-edit';
import { DODOJO_MESSAGES } from '@/lib/dodojo/shared';
import type { CardStage } from '@/types';

export const LAST_VISIT_KEY = 'atrium:exposition:lastVisit';
export const SEEN_STAGES_KEY = 'atrium:exposition:seenStages';
const STAGES: ReadonlySet<string> = new Set(['base', 'nv1', 'nv2']);

export type SyncEvent = { syncedAt: string; cardId: string; cardLabel: string; archived: boolean };

// Première visite (lastVisit absent ou illisible) : aucun toast.
export function syncReturnMessage(events: SyncEvent[], lastVisit: string | null): string | null {
  const since = lastVisit ? Date.parse(lastVisit) : Number.NaN;
  if (Number.isNaN(since)) return null;
  const fresh = events.filter(event => Date.parse(event.syncedAt) > since);
  if (fresh.length === 0) return null;
  const archived = [...new Map(fresh.filter(e => e.archived).map(e => [e.cardId, e.cardLabel])).values()];
  const parts = [DODOJO_MESSAGES.returnToast(fresh.length)];
  if (archived.length === 1) parts.push(DODOJO_MESSAGES.archivedOne(archived[0]));
  if (archived.length > 1) parts.push(DODOJO_MESSAGES.archivedMany(archived.length));
  return parts.join(' ');
}

export function parseSeenStages(raw: string | null): Record<string, CardStage> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter(
        (entry): entry is [string, CardStage] => typeof entry[1] === 'string' && STAGES.has(entry[1])
      )
    );
  } catch (error) {
    console.warn('[dodojo/return] stades mémorisés illisibles', error instanceof Error ? error.message : error);
    return {};
  }
}

// Cartes dont le stade a monté depuis la dernière visite (jamais à la baisse,
// jamais pour une carte inconnue de la mémoire).
export function stageRises(seen: Record<string, CardStage>, current: Record<string, CardStage>): string[] {
  return Object.entries(current)
    .filter(([cardId, stage]) => seen[cardId] !== undefined && isStageRise(seen[cardId], stage))
    .map(([cardId]) => cardId);
}
```

Créer `lib/dodojo/return.test.ts` :

```ts
import { describe, it, expect, vi } from 'vitest';
import { parseSeenStages, stageRises, syncReturnMessage, type SyncEvent } from './return';

const ev = (o: Partial<SyncEvent>): SyncEvent => ({
  syncedAt: '2026-10-15T21:00:00.000Z', cardId: 'c1', cardLabel: 'Salle de bain', archived: false, ...o,
});

describe('syncReturnMessage', () => {
  it('première visite → aucun toast', () => {
    expect(syncReturnMessage([ev({})], null)).toBeNull();
  });
  it('compte les éléments synchronisés depuis la dernière visite', () => {
    expect(syncReturnMessage([ev({}), ev({ syncedAt: '2026-10-14T21:00:00.000Z' })], '2026-10-15T08:00:00.000Z')).toBe(
      '1 élément(s) coché(s) via Dodojo depuis ta dernière visite.'
    );
  });
  it('rien de neuf → aucun toast', () => {
    expect(syncReturnMessage([ev({})], '2026-10-16T08:00:00.000Z')).toBeNull();
  });
  it('carte archivée annoncée (une, puis plusieurs)', () => {
    const since = '2026-10-15T08:00:00.000Z';
    expect(syncReturnMessage([ev({ archived: true }), ev({ archived: true })], since)).toBe(
      '2 élément(s) coché(s) via Dodojo depuis ta dernière visite. « Salle de bain » a rejoint le Panthéon.'
    );
    expect(syncReturnMessage([ev({ archived: true }), ev({ cardId: 'c2', cardLabel: 'Jardin', archived: true })], since)).toBe(
      '2 élément(s) coché(s) via Dodojo depuis ta dernière visite. 2 cartes ont rejoint le Panthéon.'
    );
  });
});

describe('parseSeenStages', () => {
  it('valide, filtre les stades inconnus, tolère le JSON cassé', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(parseSeenStages('{"c1":"nv1","c2":"shiny","c3":3}')).toEqual({ c1: 'nv1' });
    expect(parseSeenStages('{oops')).toEqual({});
    expect(parseSeenStages(null)).toEqual({});
  });
});

describe('stageRises', () => {
  it('seulement les hausses de cartes déjà vues', () => {
    expect(stageRises({ c1: 'base', c2: 'nv2', c3: 'nv1' }, { c1: 'nv1', c2: 'nv1', c3: 'nv1', c4: 'nv2' })).toEqual(['c1']);
  });
});
```

Run: `npx vitest run lib/dodojo/return.test.ts` (après création) → PASS.

- [ ] **Step 2: Événements récents côté serveur**

Créer `lib/dodojo/sync-events.ts` :

```ts
// lib/dodojo/sync-events.ts
// Événements de synchro Dodojo récents pour le toast de retour (RG-26), lus
// sous la session (RLS) par app/exposition/page.tsx. Cartes archivées comprises.
// Accessoire : une erreur est loggée et donne une liste vide.

import type { SupabaseClient } from '@supabase/supabase-js';
import { projectLabel } from '@/lib/next-quests';
import type { SyncEvent } from '@/lib/dodojo/return';

type CardRef = { id: string; status: string; origin_title: string | null; name_base: string };

function toEvent(syncedAt: string, card: CardRef): SyncEvent {
  return { syncedAt, cardId: card.id, cardLabel: projectLabel(card), archived: card.status === 'ARCHIVED' };
}

export async function getRecentSyncEvents(db: SupabaseClient, sinceIso: string): Promise<SyncEvent[]> {
  const [quests, steps] = await Promise.all([
    db
      .from('quests')
      .select('synced_from_dodojo_at, cards!inner(id, status, origin_title, name_base)')
      .gte('synced_from_dodojo_at', sinceIso),
    db
      .from('quest_steps')
      .select('synced_from_dodojo_at, quests!inner(cards!inner(id, status, origin_title, name_base))')
      .gte('synced_from_dodojo_at', sinceIso),
  ]);
  if (quests.error || steps.error) {
    console.error('[dodojo/sync-events]', quests.error?.message ?? steps.error?.message);
    return [];
  }
  return [
    ...((quests.data ?? []) as { synced_from_dodojo_at: string; cards: CardRef }[]).map(row =>
      toEvent(row.synced_from_dodojo_at, row.cards)
    ),
    ...((steps.data ?? []) as { synced_from_dodojo_at: string; quests: { cards: CardRef } }[]).map(row =>
      toEvent(row.synced_from_dodojo_at, row.quests.cards)
    ),
  ];
}
```

Le mock Supabase n'a pas `gte` dans `CHAIN_METHODS` (`lib/__tests__/supabase-mock.ts`) : **l'ajouter** à la liste. Créer `lib/dodojo/sync-events.test.ts`, avec 2 tests :
1. deux réponses (quêtes, sous-étapes) avec une carte `HAND` et une carte `ARCHIVED` → 2 événements, `archived` correct, `cardLabel` = `origin_title`, et `gte` appelé avec `('synced_from_dodojo_at', since)` ;
2. une erreur → `[]` (et `console.error` espionné).

- [ ] **Step 3: Hook `useDodojoReturn` et ses tests**

Créer `components/card/useDodojoReturn.ts` :

```ts
// components/card/useDodojoReturn.ts
// RG-26 : au chargement de l'Exposition, toast des éléments cochés via Dodojo
// depuis la dernière visite et célébration rejouée sur une montée de stade.
// localStorage peut être indisponible (navigation privée) : jamais d'erreur.
'use client';

import { useEffect, useRef } from 'react';
import {
  LAST_VISIT_KEY, SEEN_STAGES_KEY, parseSeenStages, stageRises, syncReturnMessage, type SyncEvent,
} from '@/lib/dodojo/return';
import type { CardStage } from '@/types';

const RETURN_TOAST_MS = 8000;

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    console.warn('[useDodojoReturn] lecture localStorage', error instanceof Error ? error.message : error);
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch (error) {
    console.warn('[useDodojoReturn] écriture localStorage', error instanceof Error ? error.message : error);
  }
}

export function useDodojoReturn({
  stages,
  events,
  celebrate,
  showToast,
}: {
  stages: Record<string, CardStage>;
  events: SyncEvent[];
  celebrate: (cardId: string) => void;
  showToast: (message: string, options?: { durationMs?: number }) => void;
}): void {
  const done = useRef(false);
  const stagesKey = JSON.stringify(stages);

  // Une fois par chargement : comparer AVANT de mémoriser.
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const message = syncReturnMessage(events, readStorage(LAST_VISIT_KEY));
    if (message) showToast(message, { durationMs: RETURN_TOAST_MS });
    for (const cardId of stageRises(parseSeenStages(readStorage(SEEN_STAGES_KEY)), stages)) celebrate(cardId);
    writeStorage(LAST_VISIT_KEY, new Date().toISOString());
    // Exécuté au montage seulement (garde `done`) : les dépendances ne doivent pas le rejouer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stades vus mémorisés à chaque changement : une coche faite pendant la
  // visite ne rejouera pas sa célébration au prochain chargement.
  useEffect(() => {
    writeStorage(SEEN_STAGES_KEY, stagesKey);
  }, [stagesKey]);
}
```

Créer `components/card/useDodojoReturn.test.ts` (`// @vitest-environment jsdom`, `renderHook` de `@testing-library/react`), avec `localStorage.clear()` en `beforeEach` :
1. première visite (aucune clé) → aucun toast, aucune célébration ; ensuite `LAST_VISIT_KEY` est posé et `SEEN_STAGES_KEY` vaut le JSON des stades ;
2. clé `LAST_VISIT_KEY` antérieure à un événement → `showToast` appelé avec « 1 élément(s) coché(s) via Dodojo depuis ta dernière visite. » et `{ durationMs: 8000 }` ;
3. `SEEN_STAGES_KEY = {"c1":"base"}` et stades `{ c1: 'nv1' }` → `celebrate('c1')` une fois ;
4. `rerender` avec de nouveaux stages → `SEEN_STAGES_KEY` mis à jour, aucune nouvelle célébration ;
5. **localStorage indisponible** : `vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); })` et de même pour `setItem` → aucun toast, aucune célébration, aucune erreur levée.

- [ ] **Step 4: Exposer `celebrate` et brancher le hook**

1. `components/card/useExpositionChecks.ts` : ajouter `celebrate` à l'objet renvoyé (`return { liveCards, gridCards, retainedIds, celebrations, pendingCardIds, check, celebrate };`).
2. `components/card/ExpositionClient.tsx` :
   - nouvelle prop `syncEvents?: SyncEvent[]` (défaut `[]`, type importé de `@/lib/dodojo/return`) ;
   - calcul `const stages = Object.fromEntries(initialCards.map(card => [card.id, getStage(card.quests.filter(q => q.is_completed).length, card.quests.length)]));` (`getStage` de `@/lib/card-evolution`) ;
   - appel `useDodojoReturn({ stages, events: syncEvents, celebrate: id => checks.celebrate(id, 'stage'), showToast });`.
3. `app/exposition/page.tsx` : dans `getDodojoView`, ou dans une fonction voisine qui partage le même client, lire `getRecentSyncEvents(supabase, new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString())` et passer `syncEvents` à `ExpositionClient`. Seul le serveur fournit « maintenant » ici (pas de `Date.now()` au rendu client).

- [ ] **Step 5: Badge « Coché via Dodojo » dans l'inspecteur**

Dans `components/card/CardInspector.tsx`, ajouter un second badge (même style que `dodojoBadge`) avec `DODOJO_MESSAGES.syncedViaDodojo`. Pour chaque ligne :
- quête **sans sous-étape** cochée avec `synced_from_dodojo_at` → badge « Coché via Dodojo » **à la place** de « Dans Dodojo » ;
- sous-étape cochée avec `synced_from_dodojo_at` → idem ;
- sinon, comportement inchangé.

Tests à ajouter dans `CardInspector.test.tsx`, dans le `describe` Dodojo existant :
- une quête cochée avec `dodojo_task_id` et `synced_from_dodojo_at` affiche « Coché via Dodojo » et pas « Dans Dodojo » ;
- une sous-étape idem ;
- une quête décochée avec `dodojo_task_id` affiche toujours « Dans Dodojo ».

- [ ] **Step 6: Lancer les tests ciblés, puis la suite complète, lint et build**

Run: `npx vitest run lib/dodojo/return.test.ts lib/dodojo/sync-events.test.ts components/card/useDodojoReturn.test.ts components/card/CardInspector.test.tsx components/card/ExpositionClient*.test.tsx`
Run: `npm run test:run && npm run lint && npm run build`
Expected : tout vert. Si un test d'`ExpositionClient` échoue à cause du nouveau toast ou de `localStorage` (jsdom), vérifier d'abord que l'échec ne vient pas d'un vrai défaut, puis vider `localStorage` en `beforeEach` dans les fichiers concernés.

- [ ] **Step 7: Commit**

```bash
git add lib/dodojo/return.ts lib/dodojo/return.test.ts lib/dodojo/sync-events.ts lib/dodojo/sync-events.test.ts lib/__tests__/supabase-mock.ts components/card/useDodojoReturn.ts components/card/useDodojoReturn.test.ts components/card/useExpositionChecks.ts components/card/ExpositionClient.tsx app/exposition/page.tsx components/card/CardInspector.tsx components/card/CardInspector.test.tsx
git commit -m "feat: announce Dodojo sync on exposition and badge synced items

Co-Authored-By: <modèle auteur>"
```

(Ajouter au `git add` tout autre fichier de test modifié à l'étape 6.)

---

### Task 7: Documentation et clôture de RG-25/RG-26

**Files:**
- Modify: `CLAUDE.md` (racine), `lib/CLAUDE.md`, `components/card/CLAUDE.md`
- Modify: `SPECS_FONCTIONNELLES.md`, `ADR.md`, `docs/features/dodojo.md`
- Add: `docs/superpowers/plans/2026-10-15-dodojo-synchro-issue-151c.md` (ce plan, non suivi)

- [ ] **Step 1: `CLAUDE.md` racine**

1. Section **Secrets**, puce Dodojo : ajouter « `CRON_SECRET` (Vercel Production et Preview : secret envoyé par Vercel Cron en `Authorization: Bearer …` à `/api/cron/dodojo-sync`). »
2. Dans la puce `SUPABASE_SECRET_KEY` et dans le piège « **Clé service = tests uniquement, jamais côté client** », ajouter l'exception : « **Exception unique (ADR-09)** : `lib/supabase/service.ts`, importé seulement par `app/api/cron/dodojo-sync/route.ts` — vérifié par `lib/__tests__/service-key-usage.test.ts`, qui échoue si un autre fichier d'`app/`, `lib/` ou `components/` importe ce module ou lit `SUPABASE_SECRET_KEY`. »
3. Piège « **Auth = middleware obligatoire** » : ajouter `/api/cron/dodojo-sync` à la liste des routes publiques, avec « (cron Vercel sans session, protégé par `CRON_SECRET` dans la route, 401 sinon) ».
4. Ajouter le piège :

```markdown
**Dodojo : `list_tasks` renvoie du TEXTE, parsé par regex stricte (RG-26, issue #151)** — Ni JSON ni `structuredContent` : une ligne d'en-tête `Tâches du <date> — n active(s) sur m :`, puis `[x] <uuid> — titre` / `[ ] …`, sous-tâches indentées de 2 espaces, tiret U+2014, suffixes ` · deadline HH:MM` / ` · EN RETARD`. `lib/dodojo/list-tasks.ts` ne lit que le début de ligne (indentation, case, uuid) ; toute ligne non reconnue est ignorée et loggée (tronquée). Si Dodojo change ce gabarit (`../TODOGaming/lib/mcp-tools.ts`), la synchro ne cochera plus rien en silence : mettre à jour la regex **et** la fixture de `lib/dodojo/list-tasks.test.ts`. Seul `[x]` compte, les tâches abandonnées ne sont pas listées.
```

5. Règles métier critiques : remplacer les lignes RG-25 et « RG-24, RG-26 » par :

```markdown
- **RG-25/RG-26** : implémentées (#151) — connexion Dodojo (`/profil`), envoi depuis l'inspecteur (menu « ⋯ »), synchro retour (cron `0 21 * * *` + « Synchroniser maintenant »). Voir `lib/CLAUDE.md` et `components/card/CLAUDE.md`. Prérequis de déploiement : migration `20261015120000_dodojo.sql`, `DODOJO_TOKEN_ENC_KEY`, `CRON_SECRET` (`ADR.md`).
- **RG-24** (spécifiée, pas encore implémentée — fiche `docs/features/`) : découpage IA.
```

- [ ] **Step 2: `lib/CLAUDE.md`** — ajouter en fin de fichier :

```markdown
**Dodojo : synchro retour (RG-26, issue #151, PR c)** — `syncUserFromDodojo(db, userId)` (`lib/dodojo/sync.ts`) sert au cron (`db` = client service) **et** à « Synchroniser maintenant » (`syncDodojoNow`, `db` = session) : `quests`/`quest_steps` n'ont pas de `user_id`, chaque requête filtre donc par jointure (`cards!inner(user_id, status)` + `.eq('cards.user_id', userId)`, `.eq('quests.cards.user_id', userId)`), avec `status = HAND`. Coche **seulement** et de façon idempotente (`.eq('is_completed', false)` + `count: 'exact'`) les feuilles dont le `dodojo_task_id` est `[x]` dans `list_tasks(today)` ; une quête qui a des sous-étapes n'est jamais cochée directement (RG-07 via `syncQuestCompletion`). Puis `maybeArchiveCard` et `touchCardActivity` par carte touchée, `synced_from_dodojo_at` sur chaque élément, `dodojo_connections.last_synced_at`. `ServerSupabase` (`lib/quest-guards.ts`) est désormais `SupabaseClient` pour accepter le client service. **Décocher à la main** remet `synced_from_dodojo_at` à `null` (`toggleQuest`/`toggleQuestStep`) ; la synchro suivante recoche l'élément s'il est toujours `[x]` dans Dodojo **le jour même** (RG-26 coche seulement, sans mémoire des décoches). Cron : `app/api/cron/dodojo-sync/route.ts` (`isAuthorizedCron`, `lib/cron-auth.ts` : SHA-256 + `timingSafeEqual`, fail-closed sans `CRON_SECRET`), séquentiel, budget 240 s sous `maxDuration = 300`. Points reportés de la PR a traités : écriture des tokens rafraîchis réessayée une fois, clé absente loggée une fois par processus, ligne supprimée pendant un refresh refusé → `absent`.
```

- [ ] **Step 3: `components/card/CLAUDE.md`** — ajouter en fin de fichier :

```markdown
**Retour de synchro Dodojo sur l'Exposition (RG-26, issue #151)** — `app/exposition/page.tsx` passe `syncEvents` (éléments synchronisés depuis 30 jours, cartes archivées comprises, `lib/dodojo/sync-events.ts`) ; `useDodojoReturn` compare avec `localStorage` (`atrium:exposition:lastVisit`, `atrium:exposition:seenStages`) : toast « {n} élément(s) coché(s) via Dodojo depuis ta dernière visite. » (+ carte(s) partie(s) au Panthéon), et `celebrate(id, 'stage')` (exposé par `useExpositionChecks`) pour toute carte dont le stade a monté depuis la dernière visite. Première visite : rien. Les stades vus sont réécrits à chaque changement pendant la visite (sinon une coche faite sur place rejouerait sa célébration au chargement suivant). `localStorage` indisponible : tout est ignoré, jamais d'erreur. Badge « Coché via Dodojo » sur une feuille cochée avec `synced_from_dodojo_at`, à la place de « Dans Dodojo ». Tests : `useDodojoReturn.test.ts`, `lib/dodojo/return.test.ts`, `CardInspector.test.tsx`.
```

- [ ] **Step 4: `SPECS_FONCTIONNELLES.md`** — dans l'en-tête de statut, passer RG-25 et RG-26 en **implémentées** (#151) et laisser RG-24 seule « spécifiée, pas encore implémentée ». Marquer RG-25 et RG-26 « *(implémentée, #151)* » dans leurs puces. Dans le modèle de données, remplacer les mentions « **(à venir — Dodojo, RG-25/26)** » par « (RG-25/26, #151) ».

- [ ] **Step 5: `ADR.md`** — ADR-09 : statut « Acceptée (#149), implémentée (#151). » Dans « Prérequis de déploiement — issue #151 (Dodojo) », ajouter : « 4. **`CRON_SECRET`** dans Vercel Production (et Preview pour un test manuel) ; sans lui la route cron répond 401 à tous les appels. Le cron (`vercel.json`) ne s'exécute que sur le déploiement de Production. »

- [ ] **Step 6: `docs/features/dodojo.md`** — cocher les critères d'acceptation livrés (`- [x]`) et ajouter sous « Retour visuel » : « Toast : les cartes archivées par la synchro sont annoncées (« « {projet} » a rejoint le Panthéon. », ou « {k} cartes ont rejoint le Panthéon. »). Première visite : aucun toast. »

- [ ] **Step 7: Commit (docs + plan)**

```bash
git add CLAUDE.md lib/CLAUDE.md components/card/CLAUDE.md SPECS_FONCTIONNELLES.md ADR.md docs/features/dodojo.md docs/superpowers/plans/2026-10-15-dodojo-synchro-issue-151c.md
git commit -m "docs: document Dodojo sync, list_tasks parsing and cron service key exception

Co-Authored-By: <modèle auteur>"
```

---

## Fin de branche (contrôleur, pas un sous-agent)

1. Donner à l'utilisateur la commande pour créer `CRON_SECRET` (`.env.local` + Vercel Production et Preview), puis attendre sa confirmation. Aucune migration nouvelle.
2. `git push -u origin feat/dodojo-sync-151`, PR « Closes #151 » (corps terminé par la ligne d'attribution Claude Code).
3. CI verte (`test`, `e2e`, Vercel).
4. Recette sur la preview par l'utilisateur :
   - cocher dans Dodojo une tâche envoyée depuis Atrium (une quête, une sous-étape) ;
   - « Synchroniser maintenant » → « n élément(s) coché(s) » ;
   - `/exposition` → toast de retour, badge « Coché via Dodojo », célébration si un stade monte ;
   - décocher à la main → le badge disparaît.
5. Merge en squash, branche supprimée. Après le déploiement de Production :
   - vérifier dans Vercel (Settings → Cron Jobs) que `/api/cron/dodojo-sync` est enregistré, puis le lancer une fois à la main ;
   - passer l'issue #151 en « Done » sur le kanban n°5.
