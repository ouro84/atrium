# Dodojo — connexion OAuth depuis `/profil` (RG-25, issue #151, PR a/3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permettre à l'utilisateur de connecter, reconnecter et déconnecter son compte Dodojo depuis `/profil` (client OAuth 2.1 avec enregistrement dynamique et PKCE), en stockant les tokens chiffrés en AES-GCM, et fournir aux PR suivantes un accès token toujours valide (`getValidAccessToken`).

**Architecture:** Une migration unique crée `dodojo_connections` (RLS propriétaire) et ajoute dès maintenant les 3 colonnes Dodojo de `quests`/`quest_steps` (additives, nullables : un seul `db push` pour les 3 PR). `lib/crypto.ts` chiffre les secrets. `lib/dodojo/oauth.ts` parle HTTP à Dodojo (register, authorize, token, revoke). `lib/dodojo/connection.ts` lit l'état et rafraîchit les tokens de façon sûre en cas de refresh concurrent (cron + action utilisateur, PR c). Une Server Action démarre le flux (DCR → cookie httpOnly chiffré → URL d'autorisation), la route `/api/dodojo/callback` échange le code et enregistre la connexion.

**Tech Stack:** Next.js 16 App Router (Server Components, Server Actions, Route Handlers), React 19, TypeScript strict, Tailwind v4, Supabase (Postgres + RLS), `node:crypto`, Vitest + Testing Library, Playwright.

**Spec:** `docs/features/dodojo.md` (fait foi) · RG-25 dans `SPECS_FONCTIONNELLES.md` · ADR-09 dans `ADR.md` · issue #151.

**Contrat Dodojo réel** (lu dans `../TODOGaming`, HEAD `8dc0b14`, le 2026-10-15 — repo en lecture seule) :
- `POST /oauth/register` : corps JSON, lit seulement `redirect_uris` (tableau non vide, https ou loopback http) et `client_name` (≤ 200 car.). 201 → `{ client_id, token_endpoint_auth_method: "none", … }`, pas de secret. 400 `{error:"invalid_client_metadata"}`, 429 au-delà de 5/min/IP.
- `GET /oauth/authorize` : lit `client_id`, `redirect_uri` (égalité exacte avec l'URI enregistrée), `code_challenge`, `code_challenge_method` (`S256` seul), `scope`, `state`. Ignore `response_type` (on l'envoie quand même). Sans session Dodojo → `/login?next=…`, **mais le login Dodojo ignore `next`** et renvoie à l'accueil : l'utilisateur doit déjà être connecté à Dodojo. Refus → `redirect_uri?state=…&error=access_denied`. Code à usage unique, 60 s.
- `POST /oauth/token` : form-urlencoded ou JSON. `authorization_code` exige `code`, `code_verifier`, `redirect_uri`, `client_id`. `refresh_token` exige `refresh_token`, `client_id`. 200 → `{ access_token, refresh_token, token_type:"Bearer", expires_in:3600, scope }`. Erreurs `{error}` seul : `invalid_request`/`invalid_grant`/`unsupported_grant_type` (400), `rate_limited` (429), `server_error` (500). **Rotation** : chaque refresh supprime l'ancienne paire ; l'ancien refresh token renvoie ensuite `invalid_grant`. Refresh token sans expiration.
- `POST /oauth/revoke` : `token` (form ou JSON), révoque la paire entière, toujours 200.

**Décisions prises avant le plan (session du 2026-10-15) :**
- **Login Dodojo** : texte d'aide sous le bouton, « Connecte-toi d'abord à Dodojo dans ce navigateur, puis reviens ici. » + lien « Ouvrir Dodojo ». Aucun changement de flux.
- **« À reconnecter » seulement sur refus définitif** : un refresh qui renvoie 400 `invalid_grant` ou `invalid_request` (ou des tokens indéchiffrables) passe l'état à `reconnect`. 5xx, 429, réseau, timeout → échec passager (`unavailable`), état inchangé.
- **Tests** : unitaires et contrat (fetch moqué) + e2e limité à l'état « absent » de `/profil` et au retour en erreur du callback. Le vrai parcours OAuth est recetté à la main sur la preview.
- **Refresh concurrent** : l'écriture des nouveaux tokens est conditionnelle (`eq('refresh_token_enc', <ancien chiffré>)`). AES-GCM tire un IV aléatoire, donc le chiffré change à chaque écriture et sert de numéro de version. Un `invalid_grant` relit la ligne : si le refresh token a changé entre-temps, un autre processus a gagné et on réutilise ses tokens au lieu de passer à `reconnect`.
- **Cookie PKCE** : `dodojo_oauth`, chiffré avec la même clé (il contient le verifier et le `client_id`), `httpOnly`, `sameSite: 'lax'` (le retour de Dodojo est une navigation GET cross-site), `secure` en production, `path: /api/dodojo/callback`, 600 s.
- **Une nouvelle inscription DCR à chaque connexion** (le `client_id` est stocké avec les tokens). `redirect_uri` = origine de la requête + `/api/dodojo/callback`, recopiée dans le cookie pour l'échange du code.
- **Clé `DODOJO_TOKEN_ENC_KEY` identique en prod et en preview** si les deux pointent sur la même base Supabase : sinon une connexion faite en preview est illisible en prod. Une clé changée ou un chiffré corrompu → état `reconnect` (jamais une 500).
- **Lecture du chiffré par le propriétaire** : la policy RLS permet à l'utilisateur de lire sa propre ligne via PostgREST (« Synchroniser maintenant » et l'envoi tournent sous sa session et doivent lire les tokens). Il n'y lit que du chiffré, inutilisable sans la clé serveur. Accepté.

## Global Constraints

- Branche `feat/dodojo-connection-151`, jamais de commit sur `main`, jamais de merge avant CI verte.
- **Premier commit de la branche** : la modification de `.gitignore` déjà présente dans l'arbre de travail (`supabase/.temp/`), seule.
- Commits `type: description` (anglais), chaque message se termine par la ligne `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- TypeScript strict, aucun `any`. Jamais de `try/catch` vide : toute erreur capturée est loggée ou affichée.
- **Aucun token, refresh token, verifier ni chiffré dans un log**, ni dans une réponse au navigateur (props, retour de Server Action). Logger seulement des statuts HTTP, codes d'erreur et messages d'`Error`.
- Toute fonction exportée d'un module `'use server'` est un endpoint public : les helpers vivent dans des modules ordinaires (`lib/crypto.ts`, `lib/dodojo/*.ts`).
- Les modules qui importent `node:crypto` (`lib/crypto.ts`, `lib/dodojo/oauth.ts`, `lib/dodojo/connection.ts`) ne sont jamais importés par un Client Component, même pour un type. Textes et types partagés avec le client : `lib/dodojo/shared.ts` (pur).
- Toute requête sur `dodojo_connections` filtre explicitement `.eq('user_id', userId)` (en PR c, le même code tourne avec la clé service, sans RLS).
- Scopes demandés : exactement `tasks:read tasks:write`. `DODOJO_BASE_URL` par défaut `https://dodojo.vercel.app`.
- Textes UI exacts : « Connecter Dodojo » · « Reconnecter » · « Déconnecter » · « Connecte-toi d'abord à Dodojo dans ce navigateur, puis reviens ici. » · « Ouvrir Dodojo » · « Connexion à Dodojo annulée ou impossible. » · dialogue **« Déconnecter Dodojo ? »** / « Les tâches déjà envoyées restent dans Dodojo. La synchronisation s'arrête. » / bouton « Déconnecter ».
- Mobile-first Tailwind, cibles tactiles ≥ 44 px (`min-h-11`).
- Les e2e tournent contre la base Supabase **de prod** : `/profil` lit `dodojo_connections`, donc la migration doit être appliquée en prod (par l'utilisateur, `! npx supabase db push --linked`) **avant** la CI e2e de la branche, sinon `/profil` lève une erreur (y compris pour `e2e/profil-stats.spec.ts`).

## Review Focus

1. **Deux refresh concurrents** (cron à 21 h + « Synchroniser maintenant », PR c) : le perdant reçoit `invalid_grant` ; la connexion doit rester `connected` et le perdant doit repartir avec les tokens du gagnant. Tests Task 4 « course : update à 0 ligne » et « course : invalid_grant mais refresh token changé ».
2. **Clé `DODOJO_TOKEN_ENC_KEY` changée ou chiffré corrompu** : `getValidAccessToken` doit passer la connexion à `reconnect` sans lever, et `/profil` doit s'afficher. Test Task 4 « chiffré illisible → reconnect ».
3. **L'utilisateur refuse le consentement, ou revient après l'expiration du cookie** (> 10 min, par exemple après s'être connecté à Dodojo) : retour sur `/profil?dodojo=error` avec « Connexion à Dodojo annulée ou impossible. », jamais une page d'erreur. Tests Task 5 (route) et e2e Task 6.
4. **Reconnexion d'une connexion à l'état `reconnect`** : le callback doit remplacer `client_id` et tokens et remettre `status = 'connected'` (upsert, pas insert). Test Task 5 « payload de l'upsert ».
5. **Révocation impossible à la déconnexion** (Dodojo en panne, chiffré illisible) : la ligne est quand même supprimée et l'UI repasse à « absent ». Tests Task 5 `disconnectDodojo`.

---

### Task 1: Branche, `.gitignore`, migration Dodojo et tests d'isolation RLS

**Files:**
- Modify: `.gitignore` (déjà modifié dans l'arbre de travail : commit seul)
- Create: `supabase/migrations/20261015120000_dodojo.sql`
- Modify: `lib/__tests__/rls.integration.test.ts` (nouveau `describe` en fin de fichier)

**Interfaces:**
- Produces: table `public.dodojo_connections` (`user_id uuid pk`, `client_id text`, `access_token_enc text`, `refresh_token_enc text`, `expires_at timestamptz`, `status text in ('connected','reconnect')`, `last_synced_at timestamptz null`, `created_at`, `updated_at`) ; colonnes nullables `dodojo_task_id text`, `dodojo_sent_at timestamptz`, `synced_from_dodojo_at timestamptz` sur `public.quests` **et** `public.quest_steps`.

Le poste de dev n'a pas de stack Supabase locale : le SQL et les tests d'isolation sont validés par le job CI `rls-db` (`.github/workflows/rls.yml`, déclenché par tout changement sous `supabase/**`). Les tests s'auto-skippent en local.

- [ ] **Step 1: Créer la branche (l'arbre de travail garde la modification de `.gitignore`)**

```bash
git checkout main && git pull && git checkout -b feat/dodojo-connection-151
git diff .gitignore
```

Expected : le diff montre seulement l'ajout de `supabase/.temp/` et son commentaire.

- [ ] **Step 2: Commit `.gitignore` seul**

```bash
git add .gitignore
git commit -m "chore: ignore Supabase CLI local cache

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 3: Écrire les tests d'isolation**

Ajouter en fin de `lib/__tests__/rls.integration.test.ts` :

```ts
describe.skipIf(!RUN)('RLS dodojo_connections + colonnes Dodojo (RG-25, issue #151)', () => {
  let userA: { id: string; client: SupabaseClient };
  let userB: { id: string; client: SupabaseClient };

  const connection = (userId: string) => ({
    user_id: userId,
    client_id: 'client-test',
    access_token_enc: 'v1.iv.ct.tag',
    refresh_token_enc: 'v1.iv2.ct2.tag2',
    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    status: 'connected',
  });

  beforeAll(async () => {
    userA = await makeUser(`dodojo-a-${Date.now()}@test.local`);
    userB = await makeUser(`dodojo-b-${Date.now()}@test.local`);
    // user_id omis : la valeur par défaut auth.uid() s'applique.
    const { user_id: _omit, ...withoutUser } = connection(userA.id);
    const { error } = await userA.client.from('dodojo_connections').insert(withoutUser);
    if (error) throw new Error(error.message);
  });

  afterAll(async () => {
    const a = admin();
    await a.auth.admin.deleteUser(userA.id);
    await a.auth.admin.deleteUser(userB.id);
  });

  it('A lit sa propre connexion', async () => {
    const { data, error } = await userA.client.from('dodojo_connections').select('user_id, status');
    expect(error).toBeNull();
    expect(data).toEqual([{ user_id: userA.id, status: 'connected' }]);
  });

  it('B ne lit pas la connexion de A', async () => {
    const { data, error } = await userB.client.from('dodojo_connections').select('*').eq('user_id', userA.id);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('B ne peut pas créer une connexion au nom de A', async () => {
    const { error } = await userB.client.from('dodojo_connections').insert(connection(userA.id));
    expect(error).not.toBeNull();
  });

  it('B ne peut ni modifier ni supprimer la connexion de A', async () => {
    const upd = await userB.client
      .from('dodojo_connections')
      .update({ status: 'reconnect' }, { count: 'exact' })
      .eq('user_id', userA.id);
    expect(upd.count ?? 0).toBe(0);
    const del = await userB.client.from('dodojo_connections').delete({ count: 'exact' }).eq('user_id', userA.id);
    expect(del.count ?? 0).toBe(0);
    const { data } = await admin().from('dodojo_connections').select('status').eq('user_id', userA.id).single();
    expect(data).toEqual({ status: 'connected' });
  });

  it('refuse un statut hors domaine', async () => {
    const { error } = await userA.client
      .from('dodojo_connections')
      .update({ status: 'expired' })
      .eq('user_id', userA.id);
    expect(error).not.toBeNull();
  });

  it('quests et quest_steps portent les colonnes Dodojo', async () => {
    for (const table of ['quests', 'quest_steps']) {
      const { error } = await admin()
        .from(table)
        .select('dodojo_task_id, dodojo_sent_at, synced_from_dodojo_at')
        .limit(1);
      expect(error, table).toBeNull();
    }
  });

  it('supprimer le compte supprime la connexion (cascade)', async () => {
    const temp = await makeUser(`dodojo-c-${Date.now()}@test.local`);
    const { error } = await temp.client.from('dodojo_connections').insert(connection(temp.id));
    expect(error).toBeNull();
    await admin().auth.admin.deleteUser(temp.id);
    const { data } = await admin().from('dodojo_connections').select('user_id').eq('user_id', temp.id);
    expect(data).toEqual([]);
  });
});
```

Si ESLint signale `_omit` comme variable inutilisée, remplacer la déstructuration par un objet littéral sans `user_id` (mêmes champs que `connection()`).

- [ ] **Step 4: Écrire la migration**

Créer `supabase/migrations/20261015120000_dodojo.sql` :

```sql
-- supabase/migrations/20261015120000_dodojo.sql
-- RG-25 / RG-26 / ADR-09 (issue #151) : intégration Dodojo.
-- Une connexion OAuth par utilisateur, tokens chiffrés AES-GCM côté
-- applicatif (lib/crypto.ts) : la base seule ne suffit pas à agir dans Dodojo.
-- Les colonnes de quests/quest_steps servent à l'envoi (PR b) et à la synchro
-- retour (PR c) ; ajoutées ici pour un seul db push.

create table public.dodojo_connections (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  client_id text not null,
  access_token_enc text not null,
  refresh_token_enc text not null,
  expires_at timestamptz not null,
  status text not null default 'connected' check (status in ('connected', 'reconnect')),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.dodojo_connections enable row level security;

create policy "dodojo_connections_owner_all" on public.dodojo_connections
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

alter table public.quests
  add column dodojo_task_id text,
  add column dodojo_sent_at timestamptz,
  add column synced_from_dodojo_at timestamptz;

alter table public.quest_steps
  add column dodojo_task_id text,
  add column dodojo_sent_at timestamptz,
  add column synced_from_dodojo_at timestamptz;
```

- [ ] **Step 5: Vérifier que les tests s'auto-skippent en local**

Run: `npx vitest run lib/__tests__/rls.integration.test.ts`
Expected : toutes les suites `skipped`, aucun échec. La validation réelle a lieu dans le job CI `rls-db`.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20261015120000_dodojo.sql lib/__tests__/rls.integration.test.ts
git commit -m "feat: add dodojo_connections table and Dodojo columns on quests

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Chiffrement AES-256-GCM (`lib/crypto.ts`)

**Files:**
- Create: `lib/crypto.ts`
- Test: `lib/crypto.test.ts`

**Interfaces:**
- Produces:
  - `loadEncryptionKey(raw?: string): Buffer` (défaut `process.env.DODOJO_TOKEN_ENC_KEY` ; lève si absente ou si elle ne décode pas en 32 octets)
  - `encryptSecret(plain: string, key?: Buffer): string` → `v1.<iv>.<ciphertext>.<tag>` (base64url)
  - `decryptSecret(payload: string, key?: Buffer): string` (lève si format inconnu, tag ≠ 16 octets, clé fausse ou chiffré altéré)

- [ ] **Step 1: Écrire les tests**

Créer `lib/crypto.test.ts` :

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { randomBytes } from 'node:crypto';
import { decryptSecret, encryptSecret, loadEncryptionKey } from './crypto';

const KEY = randomBytes(32);
const ORIGINAL_ENV = process.env.DODOJO_TOKEN_ENC_KEY;

afterEach(() => {
  process.env.DODOJO_TOKEN_ENC_KEY = ORIGINAL_ENV;
});

describe('encryptSecret / decryptSecret', () => {
  it('aller-retour, y compris chaîne vide et accents', () => {
    for (const plain of ['token-abc', '', 'éàü — ✓']) {
      expect(decryptSecret(encryptSecret(plain, KEY), KEY)).toBe(plain);
    }
  });

  it('IV aléatoire : deux chiffrements du même texte diffèrent', () => {
    expect(encryptSecret('same', KEY)).not.toBe(encryptSecret('same', KEY));
  });

  it('format versionné v1 en 4 parties', () => {
    expect(encryptSecret('x', KEY).split('.')).toHaveLength(4);
    expect(encryptSecret('x', KEY).startsWith('v1.')).toBe(true);
  });

  it('chiffré altéré → lève', () => {
    const [v, iv, ct, tag] = encryptSecret('secret', KEY).split('.');
    const flipped = Buffer.from(ct, 'base64url');
    flipped[0] ^= 1;
    expect(() => decryptSecret([v, iv, flipped.toString('base64url'), tag].join('.'), KEY)).toThrow();
  });

  it('tag tronqué → lève (pas de tag court accepté)', () => {
    const [v, iv, ct, tag] = encryptSecret('secret', KEY).split('.');
    const short = Buffer.from(tag, 'base64url').subarray(0, 4).toString('base64url');
    expect(() => decryptSecret([v, iv, ct, short].join('.'), KEY)).toThrow();
  });

  it('mauvaise clé → lève', () => {
    expect(() => decryptSecret(encryptSecret('secret', KEY), randomBytes(32))).toThrow();
  });

  it('format inconnu → lève', () => {
    expect(() => decryptSecret('v2.a.b.c', KEY)).toThrow('Format chiffré inconnu');
    expect(() => decryptSecret('plain-token', KEY)).toThrow('Format chiffré inconnu');
  });

  it('clé lue depuis DODOJO_TOKEN_ENC_KEY par défaut', () => {
    process.env.DODOJO_TOKEN_ENC_KEY = KEY.toString('base64');
    expect(decryptSecret(encryptSecret('env'))).toBe('env');
  });
});

describe('loadEncryptionKey', () => {
  it('absente → lève', () => {
    expect(() => loadEncryptionKey('')).toThrow('DODOJO_TOKEN_ENC_KEY manquante');
  });

  it('longueur ≠ 32 octets → lève', () => {
    expect(() => loadEncryptionKey(randomBytes(16).toString('base64'))).toThrow('32 octets');
  });

  it('32 octets base64 → Buffer de 32 octets', () => {
    expect(loadEncryptionKey(KEY.toString('base64'))).toHaveLength(32);
  });
});
```

- [ ] **Step 2: Lancer les tests (échec attendu)**

Run: `npx vitest run lib/crypto.test.ts`
Expected : FAIL, `Failed to resolve import "./crypto"`.

- [ ] **Step 3: Implémenter**

Créer `lib/crypto.ts` :

```ts
// lib/crypto.ts
// Chiffrement applicatif AES-256-GCM des secrets stockés en base (tokens
// Dodojo, ADR-09 / RG-25). Module serveur uniquement : jamais importé par un
// Client Component (la clé ne doit pas atteindre le navigateur).
// Format : v1.<iv>.<ciphertext>.<tag>, en base64url. L'IV est aléatoire : deux
// chiffrements du même texte diffèrent, ce qui permet d'utiliser le chiffré
// comme numéro de version (refresh concurrent, lib/dodojo/connection.ts).

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

export function loadEncryptionKey(raw: string | undefined = process.env.DODOJO_TOKEN_ENC_KEY): Buffer {
  if (!raw) throw new Error('DODOJO_TOKEN_ENC_KEY manquante');
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new Error('DODOJO_TOKEN_ENC_KEY doit faire 32 octets (base64)');
  return key;
}

export function encryptSecret(plain: string, key: Buffer = loadEncryptionKey()): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [VERSION, iv, ciphertext, cipher.getAuthTag()]
    .map(part => (typeof part === 'string' ? part : part.toString('base64url')))
    .join('.');
}

export function decryptSecret(payload: string, key: Buffer = loadEncryptionKey()): string {
  const parts = payload.split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) throw new Error('Format chiffré inconnu');
  const [, iv, ciphertext, tag] = parts.map(part => Buffer.from(part, 'base64url'));
  if (tag.length !== TAG_BYTES) throw new Error('Tag d’authentification invalide');
  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}
```

- [ ] **Step 4: Lancer les tests**

Run: `npx vitest run lib/crypto.test.ts`
Expected : PASS (11 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/crypto.ts lib/crypto.test.ts
git commit -m "feat: add AES-256-GCM secret encryption helper

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Client OAuth Dodojo (`lib/dodojo/oauth.ts`) et textes partagés (`lib/dodojo/shared.ts`)

**Files:**
- Create: `lib/dodojo/shared.ts`
- Create: `lib/dodojo/oauth.ts`
- Test: `lib/dodojo/oauth.test.ts`

**Interfaces:**
- Consumes: `encryptSecret`, `decryptSecret` (Task 2).
- Produces (`lib/dodojo/shared.ts`, pur, importable côté client) :
  - `type DodojoStatus = 'absent' | 'connected' | 'reconnect'`
  - `DODOJO_MESSAGES` : `{ oauthFailed, loginHint, expired, reconnectNeeded, disconnectTitle, disconnectBody, dbError }`
- Produces (`lib/dodojo/oauth.ts`, serveur) :
  - constantes `DODOJO_DEFAULT_URL`, `DODOJO_SCOPES`, `DODOJO_CALLBACK_PATH`, `DODOJO_OAUTH_COOKIE`, `DODOJO_OAUTH_COOKIE_MAX_AGE_S`
  - `dodojoBaseUrl(): string`
  - `requestOrigin(h: Pick<Headers, 'get'>): string | null` (accepte le `ReadonlyHeaders` de `next/headers`)
  - `createPkcePair(): { verifier: string; challenge: string }`, `createState(): string`
  - `class DodojoOAuthError extends Error`
  - `registerClient(redirectUri: string): Promise<string>` (lève `DodojoOAuthError` ou une erreur réseau)
  - `buildAuthorizeUrl(p: { clientId: string; redirectUri: string; challenge: string; state: string }): string`
  - `type TokenSet = { accessToken: string; refreshToken: string; expiresAt: Date }`
  - `exchangeCode(p: { clientId: string; redirectUri: string; code: string; verifier: string }, now?: Date): Promise<TokenSet>` (lève)
  - `type RefreshOutcome = { kind: 'ok'; tokens: TokenSet } | { kind: 'invalid' } | { kind: 'transient' }`
  - `refreshTokens(clientId: string, refreshToken: string, now?: Date): Promise<RefreshOutcome>` (ne lève jamais)
  - `revokeToken(token: string): Promise<boolean>` (ne lève jamais)
  - `type OAuthPending = { state: string; verifier: string; clientId: string; redirectUri: string }`, `sealPending(p): string`, `openPending(value: string | undefined): OAuthPending | null`

- [ ] **Step 1: Créer `lib/dodojo/shared.ts`**

```ts
// lib/dodojo/shared.ts
// Textes et types Dodojo (RG-25) partagés entre serveur et Client Components.
// Module PUR : aucun import de node:crypto ni de Supabase, sinon un Client
// Component qui l'importe embarquerait du code serveur.

export type DodojoStatus = 'absent' | 'connected' | 'reconnect';

export const DODOJO_MESSAGES = {
  oauthFailed: 'Connexion à Dodojo annulée ou impossible.',
  loginHint: "Connecte-toi d'abord à Dodojo dans ce navigateur, puis reviens ici.",
  expired: 'Connexion Dodojo expirée — reconnecte-la dans ton profil.',
  reconnectNeeded: 'Connexion Dodojo expirée.',
  disconnectTitle: 'Déconnecter Dodojo ?',
  disconnectBody: "Les tâches déjà envoyées restent dans Dodojo. La synchronisation s'arrête.",
  dbError: 'Erreur base de données',
} as const;
```

- [ ] **Step 2: Écrire les tests de `oauth.ts`**

Créer `lib/dodojo/oauth.test.ts` :

```ts
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { createHash, randomBytes } from 'node:crypto';
import {
  buildAuthorizeUrl,
  createPkcePair,
  dodojoBaseUrl,
  exchangeCode,
  openPending,
  refreshTokens,
  registerClient,
  requestOrigin,
  revokeToken,
  sealPending,
  DodojoOAuthError,
} from './oauth';

const fetchMock = vi.fn();
const NOW = new Date('2026-10-15T10:00:00.000Z');

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeAll(() => {
  process.env.DODOJO_TOKEN_ENC_KEY = randomBytes(32).toString('base64');
});

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  delete process.env.DODOJO_BASE_URL;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('dodojoBaseUrl', () => {
  it('défaut https://dodojo.vercel.app', () => {
    expect(dodojoBaseUrl()).toBe('https://dodojo.vercel.app');
  });
  it('lit DODOJO_BASE_URL et retire le / final', () => {
    process.env.DODOJO_BASE_URL = 'http://localhost:4000/ ';
    expect(dodojoBaseUrl()).toBe('http://localhost:4000');
  });
});

describe('requestOrigin', () => {
  it('préfère l’en-tête Origin', () => {
    expect(requestOrigin(new Headers({ origin: 'https://atrium-git-x.vercel.app', host: 'other' }))).toBe(
      'https://atrium-git-x.vercel.app'
    );
  });
  it('Origin « null » → repli sur host, https hors localhost', () => {
    expect(requestOrigin(new Headers({ origin: 'null', host: 'atrium-lime.vercel.app' }))).toBe(
      'https://atrium-lime.vercel.app'
    );
  });
  it('localhost → http', () => {
    expect(requestOrigin(new Headers({ host: 'localhost:3000' }))).toBe('http://localhost:3000');
  });
  it('x-forwarded-* prioritaires sur host', () => {
    expect(
      requestOrigin(new Headers({ host: 'internal', 'x-forwarded-host': 'atrium-lime.vercel.app', 'x-forwarded-proto': 'https' }))
    ).toBe('https://atrium-lime.vercel.app');
  });
  it('aucun en-tête → null', () => {
    expect(requestOrigin(new Headers())).toBeNull();
  });
});

describe('PKCE', () => {
  it('challenge = base64url(sha256(verifier)), verifier ≥ 43 caractères', () => {
    const { verifier, challenge } = createPkcePair();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(challenge).toBe(createHash('sha256').update(verifier).digest('base64url'));
  });
});

describe('registerClient', () => {
  it('POST JSON /oauth/register, renvoie client_id', async () => {
    fetchMock.mockResolvedValue(json(201, { client_id: 'c-1', token_endpoint_auth_method: 'none' }));
    await expect(registerClient('https://a.test/api/dodojo/callback')).resolves.toBe('c-1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://dodojo.vercel.app/oauth/register');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      client_name: 'Atrium',
      redirect_uris: ['https://a.test/api/dodojo/callback'],
    });
  });
  it('400 → DodojoOAuthError', async () => {
    fetchMock.mockResolvedValue(json(400, { error: 'invalid_client_metadata' }));
    await expect(registerClient('x')).rejects.toBeInstanceOf(DodojoOAuthError);
  });
});

describe('buildAuthorizeUrl', () => {
  it('porte tous les paramètres PKCE et les 2 scopes', () => {
    const url = new URL(
      buildAuthorizeUrl({ clientId: 'c-1', redirectUri: 'https://a.test/cb', challenge: 'ch', state: 'st' })
    );
    expect(url.origin + url.pathname).toBe('https://dodojo.vercel.app/oauth/authorize');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'c-1',
      redirect_uri: 'https://a.test/cb',
      scope: 'tasks:read tasks:write',
      state: 'st',
      code_challenge: 'ch',
      code_challenge_method: 'S256',
    });
  });
});

describe('exchangeCode', () => {
  it('POST form-urlencoded, renvoie un TokenSet avec expiresAt = now + expires_in', async () => {
    fetchMock.mockResolvedValue(
      json(200, { access_token: 'at', refresh_token: 'rt', token_type: 'Bearer', expires_in: 3600, scope: 'tasks:read tasks:write' })
    );
    const tokens = await exchangeCode({ clientId: 'c-1', redirectUri: 'https://a.test/cb', code: 'code', verifier: 'ver' }, NOW);
    expect(tokens).toEqual({ accessToken: 'at', refreshToken: 'rt', expiresAt: new Date('2026-10-15T11:00:00.000Z') });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://dodojo.vercel.app/oauth/token');
    expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(Object.fromEntries(new URLSearchParams(init.body))).toEqual({
      grant_type: 'authorization_code',
      code: 'code',
      code_verifier: 'ver',
      redirect_uri: 'https://a.test/cb',
      client_id: 'c-1',
    });
  });
  it('invalid_grant → DodojoOAuthError', async () => {
    fetchMock.mockResolvedValue(json(400, { error: 'invalid_grant' }));
    await expect(
      exchangeCode({ clientId: 'c', redirectUri: 'r', code: 'x', verifier: 'v' }, NOW)
    ).rejects.toBeInstanceOf(DodojoOAuthError);
  });
  it('200 sans refresh_token → DodojoOAuthError', async () => {
    fetchMock.mockResolvedValue(json(200, { access_token: 'at', expires_in: 3600 }));
    await expect(
      exchangeCode({ clientId: 'c', redirectUri: 'r', code: 'x', verifier: 'v' }, NOW)
    ).rejects.toBeInstanceOf(DodojoOAuthError);
  });
});

describe('refreshTokens', () => {
  it('200 → ok', async () => {
    fetchMock.mockResolvedValue(json(200, { access_token: 'at2', refresh_token: 'rt2', expires_in: 3600 }));
    await expect(refreshTokens('c-1', 'rt', NOW)).resolves.toEqual({
      kind: 'ok',
      tokens: { accessToken: 'at2', refreshToken: 'rt2', expiresAt: new Date('2026-10-15T11:00:00.000Z') },
    });
    expect(Object.fromEntries(new URLSearchParams(fetchMock.mock.calls[0][1].body))).toEqual({
      grant_type: 'refresh_token',
      refresh_token: 'rt',
      client_id: 'c-1',
    });
  });
  it.each([
    [400, 'invalid_grant'],
    [400, 'invalid_request'],
  ])('%i %s → invalid (refus définitif)', async (status, error) => {
    fetchMock.mockResolvedValue(json(status, { error }));
    await expect(refreshTokens('c', 'rt', NOW)).resolves.toEqual({ kind: 'invalid' });
  });
  it.each([
    [429, 'rate_limited'],
    [500, 'server_error'],
    [400, 'unsupported_grant_type'],
  ])('%i %s → transient', async (status, error) => {
    fetchMock.mockResolvedValue(json(status, { error }));
    await expect(refreshTokens('c', 'rt', NOW)).resolves.toEqual({ kind: 'transient' });
  });
  it('réseau en échec → transient, sans lever', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(refreshTokens('c', 'rt', NOW)).resolves.toEqual({ kind: 'transient' });
  });
  it('corps non JSON en 502 → transient', async () => {
    fetchMock.mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(refreshTokens('c', 'rt', NOW)).resolves.toEqual({ kind: 'transient' });
  });
  it('ne logge jamais le refresh token', async () => {
    fetchMock.mockResolvedValue(json(500, { error: 'server_error' }));
    await refreshTokens('c', 'secret-refresh-token', NOW);
    const logged = JSON.stringify([...vi.mocked(console.error).mock.calls, ...vi.mocked(console.warn).mock.calls]);
    expect(logged).not.toContain('secret-refresh-token');
  });
});

describe('revokeToken', () => {
  it('POST /oauth/revoke avec token, true sur 200', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
    await expect(revokeToken('rt')).resolves.toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://dodojo.vercel.app/oauth/revoke');
    expect(Object.fromEntries(new URLSearchParams(init.body))).toEqual({ token: 'rt' });
  });
  it('réseau en échec → false, sans lever', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(revokeToken('rt')).resolves.toBe(false);
  });
});

describe('sealPending / openPending', () => {
  const pending = { state: 's', verifier: 'v', clientId: 'c', redirectUri: 'https://a.test/cb' };
  it('aller-retour', () => {
    expect(openPending(sealPending(pending))).toEqual(pending);
  });
  it('le cookie ne contient pas le verifier en clair', () => {
    expect(sealPending({ ...pending, verifier: 'visible-verifier' })).not.toContain('visible-verifier');
  });
  it('absent, altéré ou incomplet → null', () => {
    expect(openPending(undefined)).toBeNull();
    expect(openPending('garbage')).toBeNull();
    const [v, iv, ct, tag] = sealPending(pending).split('.');
    expect(openPending([v, iv, ct.slice(1), tag].join('.'))).toBeNull();
  });
});
```

- [ ] **Step 3: Lancer les tests (échec attendu)**

Run: `npx vitest run lib/dodojo/oauth.test.ts`
Expected : FAIL, `Failed to resolve import "./oauth"`.

- [ ] **Step 4: Implémenter `lib/dodojo/oauth.ts`**

```ts
// lib/dodojo/oauth.ts
// Client OAuth 2.1 de Dodojo (RG-25, ADR-09) : enregistrement dynamique
// (RFC 7591), PKCE S256, échange du code, refresh, révocation. Contrat lu
// dans ../TODOGaming (app/oauth/*) le 2026-10-15 : client public (aucun
// secret), refresh token à rotation (l'ancien renvoie invalid_grant).
// Module ORDINAIRE, serveur uniquement (node:crypto) : jamais 'use server',
// jamais importé par un Client Component (textes et types : ./shared).
// Ne jamais logger un token, un verifier ni un chiffré.

import { createHash, randomBytes } from 'node:crypto';
import { decryptSecret, encryptSecret } from '@/lib/crypto';

export const DODOJO_DEFAULT_URL = 'https://dodojo.vercel.app';
export const DODOJO_SCOPES = 'tasks:read tasks:write';
export const DODOJO_CALLBACK_PATH = '/api/dodojo/callback';
export const DODOJO_OAUTH_COOKIE = 'dodojo_oauth';
export const DODOJO_OAUTH_COOKIE_MAX_AGE_S = 600;
const HTTP_TIMEOUT_MS = 10_000;

export class DodojoOAuthError extends Error {}

export function dodojoBaseUrl(): string {
  const raw = process.env.DODOJO_BASE_URL?.trim();
  return (raw || DODOJO_DEFAULT_URL).replace(/\/+$/, '');
}

// Origine publique de la requête : sert à construire redirect_uri, qui doit
// marcher en prod comme sur chaque preview sans configuration.
export function requestOrigin(h: Pick<Headers, 'get'>): string | null {
  const origin = h.get('origin');
  if (origin && /^https?:\/\/[^/]+$/.test(origin)) return origin;
  const host = h.get('x-forwarded-host') ?? h.get('host');
  if (!host) return null;
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const proto = h.get('x-forwarded-proto') ?? (isLocal ? 'http' : 'https');
  return `${proto}://${host}`;
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

export function createState(): string {
  return randomBytes(16).toString('base64url');
}

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await res.json();
    return body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  } catch (error) {
    console.warn('[dodojo] réponse non JSON', res.status, error instanceof Error ? error.message : error);
    return null;
  }
}

function errorCode(body: Record<string, unknown> | null): string {
  return typeof body?.error === 'string' ? body.error : '';
}

export async function registerClient(redirectUri: string): Promise<string> {
  const res = await fetch(`${dodojoBaseUrl()}/oauth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_name: 'Atrium', redirect_uris: [redirectUri] }),
    signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
  });
  const body = await readJson(res);
  if (res.status !== 201 || typeof body?.client_id !== 'string' || body.client_id === '') {
    throw new DodojoOAuthError(`register ${res.status} ${errorCode(body)}`);
  }
  return body.client_id;
}

export function buildAuthorizeUrl(p: {
  clientId: string;
  redirectUri: string;
  challenge: string;
  state: string;
}): string {
  const url = new URL(`${dodojoBaseUrl()}/oauth/authorize`);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    scope: DODOJO_SCOPES,
    state: p.state,
    code_challenge: p.challenge,
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

export type TokenSet = { accessToken: string; refreshToken: string; expiresAt: Date };

function parseTokenSet(body: Record<string, unknown> | null, now: Date): TokenSet | null {
  const accessToken = body?.access_token;
  const refreshToken = body?.refresh_token;
  const expiresIn = body?.expires_in;
  if (typeof accessToken !== 'string' || accessToken === '') return null;
  if (typeof refreshToken !== 'string' || refreshToken === '') return null;
  if (typeof expiresIn !== 'number' || !(expiresIn > 0)) return null;
  return { accessToken, refreshToken, expiresAt: new Date(now.getTime() + expiresIn * 1000) };
}

async function postToken(params: Record<string, string>): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const res = await fetch(`${dodojoBaseUrl()}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
  });
  return { status: res.status, body: await readJson(res) };
}

export async function exchangeCode(
  p: { clientId: string; redirectUri: string; code: string; verifier: string },
  now: Date = new Date()
): Promise<TokenSet> {
  const { status, body } = await postToken({
    grant_type: 'authorization_code',
    code: p.code,
    code_verifier: p.verifier,
    redirect_uri: p.redirectUri,
    client_id: p.clientId,
  });
  const tokens = status === 200 ? parseTokenSet(body, now) : null;
  if (!tokens) throw new DodojoOAuthError(`token ${status} ${errorCode(body)}`);
  return tokens;
}

export type RefreshOutcome = { kind: 'ok'; tokens: TokenSet } | { kind: 'invalid' } | { kind: 'transient' };

// Seul un refus définitif (400 invalid_grant / invalid_request) compte comme
// « à reconnecter » ; 429, 5xx, réseau et réponse illisible sont passagers.
export async function refreshTokens(clientId: string, refreshToken: string, now: Date = new Date()): Promise<RefreshOutcome> {
  let result: { status: number; body: Record<string, unknown> | null };
  try {
    result = await postToken({ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: clientId });
  } catch (error) {
    console.error('[dodojo] refresh impossible (réseau)', error instanceof Error ? error.message : error);
    return { kind: 'transient' };
  }
  if (result.status === 200) {
    const tokens = parseTokenSet(result.body, now);
    if (tokens) return { kind: 'ok', tokens };
    console.error('[dodojo] refresh : réponse 200 incomplète');
    return { kind: 'transient' };
  }
  const code = errorCode(result.body);
  if (result.status === 400 && (code === 'invalid_grant' || code === 'invalid_request')) return { kind: 'invalid' };
  console.error('[dodojo] refresh refusé', result.status, code);
  return { kind: 'transient' };
}

export async function revokeToken(token: string): Promise<boolean> {
  try {
    const res = await fetch(`${dodojoBaseUrl()}/oauth/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    });
    if (!res.ok) console.warn('[dodojo] révocation refusée', res.status);
    return res.ok;
  } catch (error) {
    console.error('[dodojo] révocation impossible (réseau)', error instanceof Error ? error.message : error);
    return false;
  }
}

// État du flux en cours, dans un cookie httpOnly chiffré (verifier PKCE,
// state, client_id, redirect_uri exacte à rejouer à l'échange du code).
export type OAuthPending = { state: string; verifier: string; clientId: string; redirectUri: string };

export function sealPending(p: OAuthPending): string {
  return encryptSecret(JSON.stringify(p));
}

export function openPending(value: string | undefined): OAuthPending | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(decryptSecret(value));
    if (parsed === null || typeof parsed !== 'object') return null;
    const { state, verifier, clientId, redirectUri } = parsed as Record<string, unknown>;
    if ([state, verifier, clientId, redirectUri].some(v => typeof v !== 'string' || v === '')) return null;
    return { state, verifier, clientId, redirectUri } as OAuthPending;
  } catch (error) {
    console.warn('[dodojo] cookie OAuth illisible', error instanceof Error ? error.message : error);
    return null;
  }
}
```

- [ ] **Step 5: Lancer les tests**

Run: `npx vitest run lib/dodojo/oauth.test.ts`
Expected : PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/dodojo/shared.ts lib/dodojo/oauth.ts lib/dodojo/oauth.test.ts
git commit -m "feat: add Dodojo OAuth client (DCR, PKCE, token, revoke)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Connexion stockée et token valide (`lib/dodojo/connection.ts`)

**Files:**
- Create: `lib/dodojo/connection.ts`
- Test: `lib/dodojo/connection.test.ts`

**Interfaces:**
- Consumes: `encryptSecret`, `decryptSecret` (Task 2) ; `refreshTokens`, `TokenSet` (Task 3) ; `DodojoStatus`, `DODOJO_MESSAGES` (Task 3, `shared.ts`).
- Produces:
  - `type DodojoDb = SupabaseClient` (client de session **ou** client service en PR c)
  - `getDodojoStatus(db: DodojoDb, userId: string): Promise<DodojoStatus>` (lève sur erreur Supabase, pour le boundary des Server Components)
  - `saveConnection(db: DodojoDb, userId: string, clientId: string, tokens: TokenSet): Promise<{ error?: string }>` (upsert, `status = 'connected'`)
  - `type AccessTokenResult = { ok: true; accessToken: string } | { ok: false; reason: 'absent' | 'reconnect' | 'unavailable' }`
  - `getValidAccessToken(db: DodojoDb, userId: string, opts?: { forceRefresh?: boolean; now?: Date }): Promise<AccessTokenResult>` (ne lève jamais ; `forceRefresh` sert au rejeu après un 401 de `/api/mcp`, PR b)

Ordre des requêtes Supabase de `getValidAccessToken` (une réponse de la file du mock par `await`) :
1. lecture de la ligne (`select … .eq('user_id') .maybeSingle()`) ;
2. si token encore valide (> 60 s) et pas `forceRefresh` → fin ;
3. sinon `refreshTokens` (moqué, pas une réponse Supabase) ;
4. `ok` → `update(…, { count: 'exact' }).eq('user_id').eq('refresh_token_enc', ancien)` ; `count = 0` → retour en 1 (au plus 2 tours) ;
5. `invalid` → relecture de la ligne ; refresh token changé → retour en 1 ; sinon `update({ status: 'reconnect' })` conditionnel.

- [ ] **Step 1: Écrire les tests**

Créer `lib/dodojo/connection.test.ts` :

```ts
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { makeSupabase, type QueryResult } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/dodojo/oauth', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/dodojo/oauth')>()),
  refreshTokens: vi.fn(),
}));

import { refreshTokens } from '@/lib/dodojo/oauth';
import { encryptSecret } from '@/lib/crypto';
import { getDodojoStatus, getValidAccessToken, saveConnection } from './connection';

const USER = 'user-1';
const NOW = new Date('2026-10-15T10:00:00.000Z');
const refreshMock = vi.mocked(refreshTokens);

function db(responses: QueryResult[]) {
  const client = makeSupabase({ responses });
  return { client, typed: client as unknown as SupabaseClient };
}

function row(over: Partial<{ access: string; refresh: string; expiresAt: string; status: string }> = {}) {
  return {
    client_id: 'client-1',
    access_token_enc: encryptSecret(over.access ?? 'access-1'),
    refresh_token_enc: over.refresh ?? encryptSecret('refresh-1'),
    expires_at: over.expiresAt ?? '2026-10-15T10:30:00.000Z',
    status: over.status ?? 'connected',
  };
}

const NEW_TOKENS = {
  accessToken: 'access-2',
  refreshToken: 'refresh-2',
  expiresAt: new Date('2026-10-15T11:00:00.000Z'),
};

beforeAll(() => {
  process.env.DODOJO_TOKEN_ENC_KEY = randomBytes(32).toString('base64');
});

beforeEach(() => {
  refreshMock.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('getDodojoStatus', () => {
  it('aucune ligne → absent', async () => {
    const { typed, client } = db([{ data: null, error: null }]);
    await expect(getDodojoStatus(typed, USER)).resolves.toBe('absent');
    expect(client.from).toHaveBeenCalledWith('dodojo_connections');
    expect(client._builder.eq).toHaveBeenCalledWith('user_id', USER);
  });
  it.each([
    ['connected', 'connected'],
    ['reconnect', 'reconnect'],
  ])('status %s → %s', async (status, expected) => {
    const { typed } = db([{ data: { status }, error: null }]);
    await expect(getDodojoStatus(typed, USER)).resolves.toBe(expected);
  });
  it('erreur Supabase → lève', async () => {
    const { typed } = db([{ data: null, error: { message: 'boom' } }]);
    await expect(getDodojoStatus(typed, USER)).rejects.toThrow('boom');
  });
});

describe('saveConnection', () => {
  it('upsert chiffré, status connected, onConflict user_id', async () => {
    const { typed, client } = db([{ error: null }]);
    await expect(saveConnection(typed, USER, 'client-9', NEW_TOKENS)).resolves.toEqual({});
    const [payload, options] = client._builder.upsert.mock.calls[0];
    expect(options).toEqual({ onConflict: 'user_id' });
    expect(payload).toMatchObject({
      user_id: USER,
      client_id: 'client-9',
      status: 'connected',
      expires_at: '2026-10-15T11:00:00.000Z',
    });
    expect(payload.access_token_enc).toMatch(/^v1\./);
    expect(JSON.stringify(payload)).not.toContain('access-2');
    expect(JSON.stringify(payload)).not.toContain('refresh-2');
  });
  it('erreur Supabase → { error }', async () => {
    const { typed } = db([{ error: { message: 'rls' } }]);
    await expect(saveConnection(typed, USER, 'c', NEW_TOKENS)).resolves.toEqual({ error: 'Erreur base de données' });
  });
});

describe('getValidAccessToken', () => {
  it('aucune ligne → absent', async () => {
    const { typed } = db([{ data: null, error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'absent' });
  });

  it('status reconnect → reconnect, sans refresh', async () => {
    const { typed } = db([{ data: row({ status: 'reconnect' }), error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'reconnect' });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('token valide plus de 60 s → access token déchiffré, sans refresh', async () => {
    const { typed } = db([{ data: row(), error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: true, accessToken: 'access-1' });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('token expirant dans moins de 60 s → refresh, update conditionnel, nouveau token', async () => {
    const current = row({ expiresAt: '2026-10-15T10:00:30.000Z' });
    refreshMock.mockResolvedValue({ kind: 'ok', tokens: NEW_TOKENS });
    const { typed, client } = db([{ data: current, error: null }, { count: 1, error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: true, accessToken: 'access-2' });
    expect(refreshMock).toHaveBeenCalledWith('client-1', 'refresh-1', NOW);
    expect(client._builder.update.mock.calls[0][1]).toEqual({ count: 'exact' });
    expect(client._builder.eq).toHaveBeenCalledWith('refresh_token_enc', current.refresh_token_enc);
  });

  it('forceRefresh rafraîchit même un token encore valide', async () => {
    refreshMock.mockResolvedValue({ kind: 'ok', tokens: NEW_TOKENS });
    const { typed } = db([{ data: row(), error: null }, { count: 1, error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW, forceRefresh: true })).resolves.toEqual({
      ok: true,
      accessToken: 'access-2',
    });
  });

  it('course : update à 0 ligne → relit et renvoie le token du gagnant', async () => {
    refreshMock.mockResolvedValue({ kind: 'ok', tokens: NEW_TOKENS });
    const { typed, client } = db([
      { data: row({ expiresAt: '2026-10-15T09:00:00.000Z' }), error: null },
      { count: 0, error: null },
      { data: row({ access: 'access-winner' }), error: null },
    ]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({
      ok: true,
      accessToken: 'access-winner',
    });
    expect(client.remaining()).toBe(0);
  });

  it('course : invalid_grant mais refresh token changé → token du gagnant, pas de reconnect', async () => {
    refreshMock.mockResolvedValue({ kind: 'invalid' });
    const stale = row({ expiresAt: '2026-10-15T09:00:00.000Z' });
    const winner = row({ access: 'access-winner', refresh: encryptSecret('refresh-winner') });
    const { typed, client } = db([
      { data: stale, error: null },
      { data: winner, error: null },
      { data: winner, error: null },
    ]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({
      ok: true,
      accessToken: 'access-winner',
    });
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('invalid_grant, refresh token inchangé → status reconnect conditionnel', async () => {
    refreshMock.mockResolvedValue({ kind: 'invalid' });
    const stale = row({ expiresAt: '2026-10-15T09:00:00.000Z' });
    const { typed, client } = db([
      { data: stale, error: null },
      { data: stale, error: null },
      { count: 1, error: null },
    ]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'reconnect' });
    expect(client._builder.update.mock.calls[0][0]).toMatchObject({ status: 'reconnect' });
    expect(client._builder.eq).toHaveBeenCalledWith('refresh_token_enc', stale.refresh_token_enc);
  });

  it('échec passager → unavailable, état inchangé', async () => {
    refreshMock.mockResolvedValue({ kind: 'transient' });
    const { typed, client } = db([{ data: row({ expiresAt: '2026-10-15T09:00:00.000Z' }), error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'unavailable' });
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('chiffré illisible (clé changée) → reconnect, sans lever', async () => {
    const broken = { ...row(), access_token_enc: 'v1.AAAA.BBBB.CCCC' };
    const { typed, client } = db([{ data: broken, error: null }, { count: 1, error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'reconnect' });
    expect(client._builder.update.mock.calls[0][0]).toMatchObject({ status: 'reconnect' });
  });

  it('lecture Supabase en erreur → unavailable, sans lever', async () => {
    const { typed } = db([{ data: null, error: { message: 'down' } }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });

  it('écriture des nouveaux tokens en erreur → token utilisable pour cet appel', async () => {
    refreshMock.mockResolvedValue({ kind: 'ok', tokens: NEW_TOKENS });
    const { typed } = db([
      { data: row({ expiresAt: '2026-10-15T09:00:00.000Z' }), error: null },
      { count: null, error: { message: 'write failed' } },
    ]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: true, accessToken: 'access-2' });
  });

  it('ne logge aucun token', async () => {
    refreshMock.mockResolvedValue({ kind: 'invalid' });
    const stale = row({ expiresAt: '2026-10-15T09:00:00.000Z' });
    const { typed } = db([{ data: stale, error: null }, { data: stale, error: null }, { count: 1, error: null }]);
    await getValidAccessToken(typed, USER, { now: NOW });
    const logged = JSON.stringify([...vi.mocked(console.error).mock.calls, ...vi.mocked(console.warn).mock.calls]);
    expect(logged).not.toContain('refresh-1');
    expect(logged).not.toContain(stale.refresh_token_enc);
  });
});
```

- [ ] **Step 2: Lancer les tests (échec attendu)**

Run: `npx vitest run lib/dodojo/connection.test.ts`
Expected : FAIL, `Failed to resolve import "./connection"`.

- [ ] **Step 3: Implémenter**

Créer `lib/dodojo/connection.ts` :

```ts
// lib/dodojo/connection.ts
// Connexion Dodojo stockée (RG-25, ADR-09) : état visible par l'UI et access
// token toujours valide pour l'envoi (PR b) et la synchro (PR c).
// `db` est le client de session (RLS) ou, dans le seul cron, le client
// service : chaque requête filtre donc explicitement sur user_id.
// Module ORDINAIRE, serveur uniquement : jamais 'use server'.

import type { SupabaseClient } from '@supabase/supabase-js';
import { decryptSecret, encryptSecret } from '@/lib/crypto';
import { refreshTokens, type TokenSet } from '@/lib/dodojo/oauth';
import { DODOJO_MESSAGES, type DodojoStatus } from '@/lib/dodojo/shared';

export type DodojoDb = SupabaseClient;

export type AccessTokenResult =
  | { ok: true; accessToken: string }
  | { ok: false; reason: 'absent' | 'reconnect' | 'unavailable' };

const TABLE = 'dodojo_connections';
const EXPIRY_MARGIN_MS = 60_000;
const MAX_ROUNDS = 2;

type ConnectionRow = {
  client_id: string;
  access_token_enc: string;
  refresh_token_enc: string;
  expires_at: string;
  status: string;
};

export async function getDodojoStatus(db: DodojoDb, userId: string): Promise<DodojoStatus> {
  const { data, error } = await db.from(TABLE).select('status').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  const row = data as { status: string } | null;
  if (!row) return 'absent';
  return row.status === 'connected' ? 'connected' : 'reconnect';
}

function encryptTokenSet(tokens: TokenSet) {
  return {
    access_token_enc: encryptSecret(tokens.accessToken),
    refresh_token_enc: encryptSecret(tokens.refreshToken),
    expires_at: tokens.expiresAt.toISOString(),
  };
}

export async function saveConnection(
  db: DodojoDb,
  userId: string,
  clientId: string,
  tokens: TokenSet
): Promise<{ error?: string }> {
  const { error } = await db.from(TABLE).upsert(
    {
      user_id: userId,
      client_id: clientId,
      ...encryptTokenSet(tokens),
      status: 'connected',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (error) {
    console.error('[dodojo] enregistrement de la connexion', error.message);
    return { error: DODOJO_MESSAGES.dbError };
  }
  return {};
}

async function loadRow(db: DodojoDb, userId: string): Promise<{ row: ConnectionRow | null } | { failed: true }> {
  const { data, error } = await db
    .from(TABLE)
    .select('client_id, access_token_enc, refresh_token_enc, expires_at, status')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.error('[dodojo] lecture de la connexion', error.message);
    return { failed: true };
  }
  return { row: data as ConnectionRow | null };
}

// Conditionnel sur le refresh token lu : ne marque jamais « à reconnecter »
// une connexion qu'un autre processus vient de rafraîchir.
async function markReconnect(db: DodojoDb, userId: string, refreshEnc: string): Promise<void> {
  const { error } = await db
    .from(TABLE)
    .update({ status: 'reconnect', updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('refresh_token_enc', refreshEnc);
  if (error) console.error('[dodojo] passage à « à reconnecter »', error.message);
}

export async function getValidAccessToken(
  db: DodojoDb,
  userId: string,
  opts: { forceRefresh?: boolean; now?: Date } = {}
): Promise<AccessTokenResult> {
  const now = opts.now ?? new Date();
  let force = opts.forceRefresh ?? false;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const loaded = await loadRow(db, userId);
    if ('failed' in loaded) return { ok: false, reason: 'unavailable' };
    const row = loaded.row;
    if (!row) return { ok: false, reason: 'absent' };
    if (row.status !== 'connected') return { ok: false, reason: 'reconnect' };

    let refreshToken: string;
    try {
      if (!force && new Date(row.expires_at).getTime() - EXPIRY_MARGIN_MS > now.getTime()) {
        return { ok: true, accessToken: decryptSecret(row.access_token_enc) };
      }
      refreshToken = decryptSecret(row.refresh_token_enc);
    } catch (error) {
      // Clé DODOJO_TOKEN_ENC_KEY changée ou chiffré corrompu : irrécupérable.
      console.error('[dodojo] tokens indéchiffrables', error instanceof Error ? error.message : error);
      await markReconnect(db, userId, row.refresh_token_enc);
      return { ok: false, reason: 'reconnect' };
    }

    const outcome = await refreshTokens(row.client_id, refreshToken, now);
    if (outcome.kind === 'transient') return { ok: false, reason: 'unavailable' };

    if (outcome.kind === 'ok') {
      const { count, error } = await db
        .from(TABLE)
        .update({ ...encryptTokenSet(outcome.tokens), updated_at: now.toISOString() }, { count: 'exact' })
        .eq('user_id', userId)
        .eq('refresh_token_enc', row.refresh_token_enc);
      if (error) {
        // Le token est valide pour cet appel ; l'ancien refresh token stocké
        // est révoqué côté Dodojo : le prochain refresh passera à « reconnect ».
        console.error('[dodojo] écriture des tokens rafraîchis', error.message);
        return { ok: true, accessToken: outcome.tokens.accessToken };
      }
      if (count === 0) {
        // Un autre processus a rafraîchi entre-temps : on reprend ses tokens.
        force = false;
        continue;
      }
      return { ok: true, accessToken: outcome.tokens.accessToken };
    }

    // invalid : refus définitif, sauf si un refresh concurrent a déjà tourné.
    const latest = await loadRow(db, userId);
    if ('failed' in latest) return { ok: false, reason: 'unavailable' };
    if (latest.row && latest.row.refresh_token_enc !== row.refresh_token_enc) {
      force = false;
      continue;
    }
    await markReconnect(db, userId, row.refresh_token_enc);
    return { ok: false, reason: 'reconnect' };
  }

  console.error('[dodojo] refresh : trop de tours concurrents');
  return { ok: false, reason: 'unavailable' };
}
```

- [ ] **Step 4: Lancer les tests**

Run: `npx vitest run lib/dodojo/connection.test.ts`
Expected : PASS. Si le test « invalid_grant mais refresh token changé » consomme une réponse de trop ou de moins, vérifier l'ordre : lecture → relecture (invalid) → lecture du tour 2, qui renvoie le token du gagnant encore valide.

- [ ] **Step 5: Commit**

```bash
git add lib/dodojo/connection.ts lib/dodojo/connection.test.ts
git commit -m "feat: store Dodojo connection and refresh tokens safely

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Server Actions `connectDodojo` / `disconnectDodojo` et route `/api/dodojo/callback`

**Files:**
- Create: `lib/dodojo-actions.ts`
- Test: `lib/dodojo-actions.test.ts`
- Create: `app/api/dodojo/callback/route.ts`
- Test: `app/api/dodojo/callback/route.test.ts`

**Interfaces:**
- Consumes: Task 3 (`registerClient`, `buildAuthorizeUrl`, `createPkcePair`, `createState`, `requestOrigin`, `revokeToken`, `sealPending`, `openPending`, `exchangeCode`, constantes) ; Task 4 (`saveConnection`) ; Task 2 (`decryptSecret`) ; `getUserOrError` (`lib/auth-user.ts`).
- Produces:
  - `connectDodojo(): Promise<{ error?: string; url?: string }>` (Server Action ; `url` = autorisation Dodojo, le client navigue)
  - `disconnectDodojo(): Promise<{ error?: string }>` (Server Action)
  - `GET /api/dodojo/callback` → 307 vers `/profil` (succès) ou `/profil?dodojo=error`, cookie `dodojo_oauth` effacé dans les deux cas.

La route est sous `/api` : sans session Atrium, le middleware répond déjà 401 (aucune modification de `lib/auth-guard.ts`).

- [ ] **Step 1: Écrire les tests des Server Actions**

Créer `lib/dodojo-actions.test.ts` :

```ts
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, type Mock } from 'vitest';
import { randomBytes } from 'node:crypto';
import { makeSupabase, type MockSupabase } from '@/lib/__tests__/supabase-mock';

const cookieSet = vi.fn();
let headerValues: Record<string, string> = {};

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ set: cookieSet })),
  headers: vi.fn(async () => new Headers(headerValues)),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/dodojo/oauth', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/dodojo/oauth')>()),
  registerClient: vi.fn(),
  revokeToken: vi.fn(),
}));

import { connectDodojo, disconnectDodojo } from './dodojo-actions';
import { createClient } from '@/lib/supabase/server';
import { openPending, registerClient, revokeToken } from '@/lib/dodojo/oauth';
import { encryptSecret } from '@/lib/crypto';
import { revalidatePath } from 'next/cache';

const USER = { id: 'user-1' };

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

beforeAll(() => {
  process.env.DODOJO_TOKEN_ENC_KEY = randomBytes(32).toString('base64');
});

beforeEach(() => {
  vi.clearAllMocks();
  headerValues = { origin: 'https://atrium-git-feat.vercel.app' };
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('connectDodojo', () => {
  it('sans session → Non authentifié, aucun appel à Dodojo', async () => {
    useSupabase(makeSupabase({ user: null }));
    await expect(connectDodojo()).resolves.toEqual({ error: 'Non authentifié' });
    expect(registerClient).not.toHaveBeenCalled();
  });

  it('DCR avec redirect_uri de l’origine courante, cookie chiffré, URL d’autorisation', async () => {
    useSupabase(makeSupabase({ user: USER }));
    vi.mocked(registerClient).mockResolvedValue('client-42');

    const result = await connectDodojo();

    expect(registerClient).toHaveBeenCalledWith('https://atrium-git-feat.vercel.app/api/dodojo/callback');
    const url = new URL(result.url ?? '');
    expect(url.pathname).toBe('/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('client-42');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');

    const [name, value, options] = cookieSet.mock.calls[0];
    expect(name).toBe('dodojo_oauth');
    expect(options).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/api/dodojo/callback', maxAge: 600 });
    const pending = openPending(value);
    expect(pending).toMatchObject({
      clientId: 'client-42',
      redirectUri: 'https://atrium-git-feat.vercel.app/api/dodojo/callback',
      state: url.searchParams.get('state'),
    });
    expect(value).not.toContain('client-42');
  });

  it('DCR en échec → message OAuth, aucun cookie', async () => {
    useSupabase(makeSupabase({ user: USER }));
    vi.mocked(registerClient).mockRejectedValue(new Error('register 429 rate_limited'));
    await expect(connectDodojo()).resolves.toEqual({ error: 'Connexion à Dodojo annulée ou impossible.' });
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it('origine introuvable → message OAuth', async () => {
    headerValues = {};
    useSupabase(makeSupabase({ user: USER }));
    await expect(connectDodojo()).resolves.toEqual({ error: 'Connexion à Dodojo annulée ou impossible.' });
    expect(registerClient).not.toHaveBeenCalled();
  });
});

describe('disconnectDodojo', () => {
  it('révoque le refresh token déchiffré puis supprime la ligne', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { refresh_token_enc: encryptSecret('refresh-1') }, error: null }, { error: null }],
    });
    useSupabase(client);
    vi.mocked(revokeToken).mockResolvedValue(true);

    await expect(disconnectDodojo()).resolves.toEqual({});
    expect(revokeToken).toHaveBeenCalledWith('refresh-1');
    expect(client._builder.delete).toHaveBeenCalled();
    expect(client._builder.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(revalidatePath).toHaveBeenCalledWith('/profil');
  });

  it('révocation impossible → supprime quand même la ligne', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { refresh_token_enc: encryptSecret('refresh-1') }, error: null }, { error: null }],
    });
    useSupabase(client);
    vi.mocked(revokeToken).mockResolvedValue(false);
    await expect(disconnectDodojo()).resolves.toEqual({});
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('chiffré illisible → pas de révocation, ligne supprimée', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { refresh_token_enc: 'v1.AAAA.BBBB.CCCC' }, error: null }, { error: null }],
    });
    useSupabase(client);
    await expect(disconnectDodojo()).resolves.toEqual({});
    expect(revokeToken).not.toHaveBeenCalled();
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('suppression en erreur → { error }', async () => {
    useSupabase(
      makeSupabase({
        user: USER,
        responses: [{ data: null, error: null }, { error: { message: 'rls' } }],
      })
    );
    await expect(disconnectDodojo()).resolves.toEqual({ error: 'Erreur base de données' });
  });

  it('sans session → Non authentifié', async () => {
    useSupabase(makeSupabase({ user: null }));
    await expect(disconnectDodojo()).resolves.toEqual({ error: 'Non authentifié' });
  });
});
```

- [ ] **Step 2: Lancer (échec attendu)**

Run: `npx vitest run lib/dodojo-actions.test.ts`
Expected : FAIL, `Failed to resolve import "./dodojo-actions"`.

- [ ] **Step 3: Implémenter `lib/dodojo-actions.ts`**

```ts
// lib/dodojo-actions.ts
// Server Actions de connexion Dodojo (RG-25, ADR-09). Chaque export est un
// endpoint public : les helpers vivent dans lib/dodojo/*.ts (modules ordinaires).
'use server';

import { cookies, headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/auth-user';
import { decryptSecret } from '@/lib/crypto';
import {
  buildAuthorizeUrl,
  createPkcePair,
  createState,
  DODOJO_CALLBACK_PATH,
  DODOJO_OAUTH_COOKIE,
  DODOJO_OAUTH_COOKIE_MAX_AGE_S,
  registerClient,
  requestOrigin,
  revokeToken,
  sealPending,
} from '@/lib/dodojo/oauth';
import { DODOJO_MESSAGES } from '@/lib/dodojo/shared';

export async function connectDodojo(): Promise<{ error?: string; url?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const origin = requestOrigin(await headers());
  if (!origin) {
    console.error('[connectDodojo] origine de la requête introuvable');
    return { error: DODOJO_MESSAGES.oauthFailed };
  }
  const redirectUri = `${origin}${DODOJO_CALLBACK_PATH}`;

  try {
    // Un enregistrement par connexion : redirect_uri suit l'origine (prod ou preview).
    const clientId = await registerClient(redirectUri);
    const { verifier, challenge } = createPkcePair();
    const state = createState();
    (await cookies()).set(DODOJO_OAUTH_COOKIE, sealPending({ state, verifier, clientId, redirectUri }), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      // lax : le retour de Dodojo est une navigation GET cross-site.
      sameSite: 'lax',
      path: DODOJO_CALLBACK_PATH,
      maxAge: DODOJO_OAUTH_COOKIE_MAX_AGE_S,
    });
    return { url: buildAuthorizeUrl({ clientId, redirectUri, challenge, state }) };
  } catch (error) {
    console.error('[connectDodojo]', error instanceof Error ? error.message : error);
    return { error: DODOJO_MESSAGES.oauthFailed };
  }
}

export async function disconnectDodojo(): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { data, error } = await supabase
    .from('dodojo_connections')
    .select('refresh_token_enc')
    .eq('user_id', auth.userId)
    .maybeSingle();
  if (error) {
    console.error('[disconnectDodojo] lecture', error.message);
    return { error: DODOJO_MESSAGES.dbError };
  }

  const row = data as { refresh_token_enc: string } | null;
  if (row) {
    // Best-effort : un échec de révocation n'empêche pas la déconnexion locale.
    try {
      await revokeToken(decryptSecret(row.refresh_token_enc));
    } catch (decryptError) {
      console.error('[disconnectDodojo] refresh token indéchiffrable', decryptError instanceof Error ? decryptError.message : decryptError);
    }
  }

  const { error: deleteError } = await supabase.from('dodojo_connections').delete().eq('user_id', auth.userId);
  if (deleteError) {
    console.error('[disconnectDodojo] suppression', deleteError.message);
    return { error: DODOJO_MESSAGES.dbError };
  }
  revalidatePath('/profil');
  return {};
}
```

- [ ] **Step 4: Lancer les tests des actions**

Run: `npx vitest run lib/dodojo-actions.test.ts`
Expected : PASS.

- [ ] **Step 5: Écrire les tests de la route**

Créer `app/api/dodojo/callback/route.test.ts` :

```ts
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, type Mock } from 'vitest';
import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { makeSupabase, type MockSupabase } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/dodojo/oauth', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/dodojo/oauth')>()),
  exchangeCode: vi.fn(),
}));

import { GET } from './route';
import { createClient } from '@/lib/supabase/server';
import { exchangeCode, sealPending } from '@/lib/dodojo/oauth';

const BASE = 'https://atrium-lime.vercel.app/api/dodojo/callback';
const PENDING = {
  state: 'state-1',
  verifier: 'verifier-1',
  clientId: 'client-1',
  redirectUri: BASE,
};
const TOKENS = { accessToken: 'at', refreshToken: 'rt', expiresAt: new Date('2026-10-15T11:00:00.000Z') };

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

function request(query: string, cookie: string | null = sealPending(PENDING)): NextRequest {
  const req = new NextRequest(`${BASE}?${query}`);
  if (cookie !== null) req.cookies.set('dodojo_oauth', cookie);
  return req;
}

function target(res: Response): string {
  const url = new URL(res.headers.get('location') ?? '');
  return url.pathname + url.search;
}

function clearsCookie(res: Response): boolean {
  const header = res.headers.get('set-cookie') ?? '';
  return header.includes('dodojo_oauth=;') && header.includes('Path=/api/dodojo/callback') && /Max-Age=0/i.test(header);
}

beforeAll(() => {
  process.env.DODOJO_TOKEN_ENC_KEY = randomBytes(32).toString('base64');
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('GET /api/dodojo/callback', () => {
  it('succès : échange du code avec le verifier du cookie, upsert, retour /profil, cookie effacé', async () => {
    const client = makeSupabase({ user: { id: 'user-1' }, responses: [{ error: null }] });
    useSupabase(client);
    vi.mocked(exchangeCode).mockResolvedValue(TOKENS);

    const res = await GET(request('code=code-1&state=state-1'));

    expect(exchangeCode).toHaveBeenCalledWith({
      clientId: 'client-1',
      redirectUri: BASE,
      code: 'code-1',
      verifier: 'verifier-1',
    });
    const [payload, options] = client._builder.upsert.mock.calls[0];
    expect(payload).toMatchObject({ user_id: 'user-1', client_id: 'client-1', status: 'connected' });
    expect(options).toEqual({ onConflict: 'user_id' });
    expect(target(res)).toBe('/profil');
    expect(clearsCookie(res)).toBe(true);
  });

  it('refus de consentement (error=access_denied) → /profil?dodojo=error, sans échange', async () => {
    const res = await GET(request('state=state-1&error=access_denied'));
    expect(exchangeCode).not.toHaveBeenCalled();
    expect(target(res)).toBe('/profil?dodojo=error');
    expect(clearsCookie(res)).toBe(true);
  });

  it('cookie absent (expiré) → erreur', async () => {
    const res = await GET(request('code=c&state=state-1', null));
    expect(exchangeCode).not.toHaveBeenCalled();
    expect(target(res)).toBe('/profil?dodojo=error');
  });

  it('state différent → erreur', async () => {
    const res = await GET(request('code=c&state=forged'));
    expect(exchangeCode).not.toHaveBeenCalled();
    expect(target(res)).toBe('/profil?dodojo=error');
  });

  it('code absent → erreur', async () => {
    const res = await GET(request('state=state-1'));
    expect(target(res)).toBe('/profil?dodojo=error');
  });

  it('échange du code en échec → erreur, aucune écriture', async () => {
    const client = makeSupabase({ user: { id: 'user-1' } });
    useSupabase(client);
    vi.mocked(exchangeCode).mockRejectedValue(new Error('token 400 invalid_grant'));
    const res = await GET(request('code=c&state=state-1'));
    expect(client._builder.upsert).not.toHaveBeenCalled();
    expect(target(res)).toBe('/profil?dodojo=error');
  });

  it('écriture en base en échec → erreur', async () => {
    useSupabase(makeSupabase({ user: { id: 'user-1' }, responses: [{ error: { message: 'rls' } }] }));
    vi.mocked(exchangeCode).mockResolvedValue(TOKENS);
    const res = await GET(request('code=c&state=state-1'));
    expect(target(res)).toBe('/profil?dodojo=error');
  });

  it('session Atrium perdue pendant l’aller-retour → erreur, sans échange', async () => {
    useSupabase(makeSupabase({ user: null }));
    const res = await GET(request('code=c&state=state-1'));
    expect(exchangeCode).not.toHaveBeenCalled();
    expect(target(res)).toBe('/profil?dodojo=error');
  });
});
```

- [ ] **Step 6: Lancer (échec attendu)**

Run: `npx vitest run app/api/dodojo/callback/route.test.ts`
Expected : FAIL, `Failed to resolve import "./route"`.

- [ ] **Step 7: Implémenter la route**

Créer `app/api/dodojo/callback/route.ts` :

```ts
// app/api/dodojo/callback/route.ts
// Retour OAuth de Dodojo (RG-25, ADR-09) : vérifie state et cookie PKCE,
// échange le code, enregistre la connexion chiffrée, puis renvoie sur /profil.
// Tout échec (refus, cookie expiré, state forgé, Dodojo en erreur) → /profil?dodojo=error.

import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { saveConnection } from '@/lib/dodojo/connection';
import { DODOJO_CALLBACK_PATH, DODOJO_OAUTH_COOKIE, exchangeCode, openPending } from '@/lib/dodojo/oauth';

export const dynamic = 'force-dynamic';

function backToProfile(request: NextRequest, failed: boolean): NextResponse {
  const res = NextResponse.redirect(new URL(failed ? '/profil?dodojo=error' : '/profil', request.url));
  res.cookies.set(DODOJO_OAUTH_COOKIE, '', { path: DODOJO_CALLBACK_PATH, maxAge: 0 });
  return res;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get('code');
  const state = params.get('state');
  const pending = openPending(request.cookies.get(DODOJO_OAUTH_COOKIE)?.value);

  if (params.get('error') || !pending || !code || !state || state !== pending.state) {
    console.warn('[dodojo/callback] retour refusé ou invalide', {
      error: params.get('error'),
      hasPending: pending !== null,
      hasCode: code !== null,
      stateMatches: pending !== null && state === pending.state,
    });
    return backToProfile(request, true);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    console.warn('[dodojo/callback] session Atrium absente');
    return backToProfile(request, true);
  }

  try {
    const tokens = await exchangeCode({
      clientId: pending.clientId,
      redirectUri: pending.redirectUri,
      code,
      verifier: pending.verifier,
    });
    const saved = await saveConnection(supabase, user.id, pending.clientId, tokens);
    if (saved.error) return backToProfile(request, true);
  } catch (error) {
    console.error('[dodojo/callback] échange du code', error instanceof Error ? error.message : error);
    return backToProfile(request, true);
  }
  return backToProfile(request, false);
}
```

- [ ] **Step 8: Lancer les deux suites**

Run: `npx vitest run lib/dodojo-actions.test.ts app/api/dodojo/callback/route.test.ts`
Expected : PASS. Si `clearsCookie` échoue sur la casse ou l'ordre des attributs, afficher `res.headers.get('set-cookie')` et adapter l'assertion au format produit par `NextResponse` (le nom, `Path` et `Max-Age=0` doivent rester vérifiés).

- [ ] **Step 9: Commit**

```bash
git add lib/dodojo-actions.ts lib/dodojo-actions.test.ts app/api/dodojo/callback/route.ts app/api/dodojo/callback/route.test.ts
git commit -m "feat: connect and disconnect Dodojo with OAuth callback

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Section Dodojo de `/profil` (UI) et e2e de l'état « absent »

**Files:**
- Create: `components/profil/DodojoClient.tsx`
- Test: `components/profil/DodojoClient.test.tsx`
- Modify: `app/profil/page.tsx`
- Modify: `e2e/helpers/admin.ts` (ajout de `cleanupDodojoConnection`)
- Create: `e2e/dodojo.spec.ts`

**Interfaces:**
- Consumes: `connectDodojo`, `disconnectDodojo` (Task 5) ; `DodojoStatus`, `DODOJO_MESSAGES` (`lib/dodojo/shared.ts`) ; `getDodojoStatus` (Task 4) ; `dodojoBaseUrl` (Task 3) ; `ConfirmDialog` (`components/ui/ConfirmDialog.tsx`, boutons « Annuler » et `confirmLabel`).
- Produces: `DodojoClient({ status, oauthError, dodojoUrl, navigate? })`. La PR c ajoutera « Synchroniser maintenant » dans l'état `connected`.

- [ ] **Step 1: Écrire les tests du composant**

Créer `components/profil/DodojoClient.test.tsx` :

```tsx
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/dodojo-actions', () => ({
  connectDodojo: vi.fn(),
  disconnectDodojo: vi.fn(),
}));

import { DodojoClient } from './DodojoClient';
import { connectDodojo, disconnectDodojo } from '@/lib/dodojo-actions';

const URL_DODOJO = 'https://dodojo.vercel.app';

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('DodojoClient — état absent', () => {
  it('bouton Connecter, texte d’aide et lien vers Dodojo', () => {
    render(<DodojoClient status="absent" oauthError={false} dodojoUrl={URL_DODOJO} />);
    expect(screen.getByRole('button', { name: 'Connecter Dodojo' })).toBeInTheDocument();
    expect(screen.getByText(/Connecte-toi d'abord à Dodojo dans ce navigateur, puis reviens ici\./)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Ouvrir Dodojo' });
    expect(link).toHaveAttribute('href', URL_DODOJO);
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('button', { name: 'Déconnecter' })).not.toBeInTheDocument();
  });

  it('clic → navigue vers l’URL d’autorisation', async () => {
    vi.mocked(connectDodojo).mockResolvedValue({ url: 'https://dodojo.vercel.app/oauth/authorize?x=1' });
    const navigate = vi.fn();
    render(<DodojoClient status="absent" oauthError={false} dodojoUrl={URL_DODOJO} navigate={navigate} />);
    await userEvent.click(screen.getByRole('button', { name: 'Connecter Dodojo' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('https://dodojo.vercel.app/oauth/authorize?x=1'));
  });

  it('échec de connexion → alerte, pas de navigation', async () => {
    vi.mocked(connectDodojo).mockResolvedValue({ error: 'Connexion à Dodojo annulée ou impossible.' });
    const navigate = vi.fn();
    render(<DodojoClient status="absent" oauthError={false} dodojoUrl={URL_DODOJO} navigate={navigate} />);
    await userEvent.click(screen.getByRole('button', { name: 'Connecter Dodojo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Connexion à Dodojo annulée ou impossible.');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('retour OAuth en erreur → alerte affichée d’emblée', () => {
    render(<DodojoClient status="absent" oauthError dodojoUrl={URL_DODOJO} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Connexion à Dodojo annulée ou impossible.');
  });
});

describe('DodojoClient — état à reconnecter', () => {
  it('message d’expiration et bouton Reconnecter qui relance le flux', async () => {
    vi.mocked(connectDodojo).mockResolvedValue({ url: 'https://dodojo.vercel.app/oauth/authorize?y=2' });
    const navigate = vi.fn();
    render(<DodojoClient status="reconnect" oauthError={false} dodojoUrl={URL_DODOJO} navigate={navigate} />);
    expect(screen.getByText('Connexion Dodojo expirée.')).toBeInTheDocument();
    expect(screen.getByText(/Connecte-toi d'abord à Dodojo/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reconnecter' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('https://dodojo.vercel.app/oauth/authorize?y=2'));
  });
});

describe('DodojoClient — état connecté', () => {
  it('Déconnecter ouvre la confirmation ; Annuler ne déconnecte pas', async () => {
    render(<DodojoClient status="connected" oauthError={false} dodojoUrl={URL_DODOJO} />);
    expect(screen.getByText('Connecté à Dodojo.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Déconnecter' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Déconnecter Dodojo ?');
    expect(dialog).toHaveTextContent("Les tâches déjà envoyées restent dans Dodojo. La synchronisation s'arrête.");
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(disconnectDodojo).not.toHaveBeenCalled();
  });

  it('confirmation → disconnectDodojo', async () => {
    vi.mocked(disconnectDodojo).mockResolvedValue({});
    render(<DodojoClient status="connected" oauthError={false} dodojoUrl={URL_DODOJO} />);
    await userEvent.click(screen.getByRole('button', { name: 'Déconnecter' }));
    const confirm = screen.getAllByRole('button', { name: 'Déconnecter' }).at(-1);
    await userEvent.click(confirm!);
    await waitFor(() => expect(disconnectDodojo).toHaveBeenCalledTimes(1));
  });

  it('déconnexion en échec → alerte', async () => {
    vi.mocked(disconnectDodojo).mockResolvedValue({ error: 'Erreur base de données' });
    render(<DodojoClient status="connected" oauthError={false} dodojoUrl={URL_DODOJO} />);
    await userEvent.click(screen.getByRole('button', { name: 'Déconnecter' }));
    await userEvent.click(screen.getAllByRole('button', { name: 'Déconnecter' }).at(-1)!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
  });
});
```

- [ ] **Step 2: Lancer (échec attendu)**

Run: `npx vitest run components/profil/DodojoClient.test.tsx`
Expected : FAIL, `Failed to resolve import "./DodojoClient"`.

- [ ] **Step 3: Implémenter le composant**

Créer `components/profil/DodojoClient.tsx` :

```tsx
// components/profil/DodojoClient.tsx
// Section Dodojo de /profil (RG-25) : trois états, connecté / à reconnecter /
// absent. L'UI ne reçoit jamais de token ni de client_id, seulement l'état.
'use client';

import { useState, useTransition } from 'react';
import { connectDodojo, disconnectDodojo } from '@/lib/dodojo-actions';
import { DODOJO_MESSAGES, type DodojoStatus } from '@/lib/dodojo/shared';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface DodojoClientProps {
  status: DodojoStatus;
  /** Retour de /api/dodojo/callback avec ?dodojo=error. */
  oauthError: boolean;
  dodojoUrl: string;
  /** Injecté par les tests ; navigation complète vers Dodojo par défaut. */
  navigate?: (url: string) => void;
}

const PRIMARY_BUTTON =
  'min-h-11 w-fit rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON =
  'min-h-11 w-fit rounded-md border border-surface-raised bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50';

export function DodojoClient({
  status,
  oauthError,
  dodojoUrl,
  navigate = url => window.location.assign(url),
}: DodojoClientProps) {
  const [error, setError] = useState<string | null>(oauthError ? DODOJO_MESSAGES.oauthFailed : null);
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  function connect() {
    setError(null);
    startTransition(async () => {
      const result = await connectDodojo();
      if (result.error || !result.url) {
        setError(result.error ?? DODOJO_MESSAGES.oauthFailed);
        return;
      }
      navigate(result.url);
    });
  }

  function disconnect() {
    setConfirming(false);
    setError(null);
    startTransition(async () => {
      const result = await disconnectDodojo();
      if (result.error) setError(result.error);
    });
  }

  const loginHint = (
    <p className="text-sm text-muted">
      {DODOJO_MESSAGES.loginHint}{' '}
      <a href={dodojoUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">
        Ouvrir Dodojo
      </a>
    </p>
  );

  return (
    <div className="flex flex-col gap-4">
      {status === 'connected' && (
        <>
          <p className="text-sm text-ink">Connecté à Dodojo.</p>
          <button type="button" onClick={() => setConfirming(true)} disabled={isPending} className={SECONDARY_BUTTON}>
            Déconnecter
          </button>
        </>
      )}

      {status === 'reconnect' && (
        <>
          <p className="text-sm text-ink">{DODOJO_MESSAGES.reconnectNeeded}</p>
          <button type="button" onClick={connect} disabled={isPending} className={PRIMARY_BUTTON}>
            Reconnecter
          </button>
          {loginHint}
        </>
      )}

      {status === 'absent' && (
        <>
          <p className="text-sm text-muted">Envoie tes quêtes dans Dodojo et rapatrie leurs coches.</p>
          <button type="button" onClick={connect} disabled={isPending} className={PRIMARY_BUTTON}>
            Connecter Dodojo
          </button>
          {loginHint}
        </>
      )}

      {error && (
        <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <ConfirmDialog
        open={confirming}
        title={DODOJO_MESSAGES.disconnectTitle}
        description={DODOJO_MESSAGES.disconnectBody}
        confirmLabel="Déconnecter"
        onConfirm={disconnect}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
```

Avant de valider les classes, vérifier que les tokens `bg-surface-raised`, `text-muted`, `text-danger` existent dans `app/globals.css` (ils sont déjà utilisés par `IdentiteClient.tsx` et `ToastProvider.tsx`) ; ne pas inventer de couleur.

- [ ] **Step 4: Lancer les tests du composant**

Run: `npx vitest run components/profil/DodojoClient.test.tsx`
Expected : PASS.

- [ ] **Step 5: Brancher la section dans `/profil`**

Dans `app/profil/page.tsx` :

1. Ajouter les imports :

```tsx
import { DodojoClient } from '@/components/profil/DodojoClient';
import { getDodojoStatus } from '@/lib/dodojo/connection';
import { dodojoBaseUrl } from '@/lib/dodojo/oauth';
```

2. Remplacer la signature :

```tsx
export default async function ProfilPage({
  searchParams,
}: {
  searchParams: Promise<{ dodojo?: string | string[] }>;
}) {
  const { dodojo } = await searchParams;
```

3. Ajouter `getDodojoStatus(supabase, user.id)` en dernier élément du `Promise.all` existant, déstructuré en `dodojoStatus` (`getDodojoStatus` lève sur erreur Supabase, ce qui déclenche le boundary d'erreur comme les autres requêtes de la page) :

```tsx
  const [{ data: categories, error: categoriesError }, archivedResult, activeResult, statsCardsResult, dodojoStatus] =
    await Promise.all([
      supabase.from('categories').select('*').order('name'),
      supabase.from('cards').select('*', { count: 'exact', head: true }).eq('status', 'ARCHIVED'),
      supabase.from('categories').select('*', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('cards').select('status, rarity, hp, category'),
      getDodojoStatus(supabase, user.id),
    ]);
```

4. Ajouter la section après « Catégories » :

```tsx
      <div role="region" aria-label="Dodojo">
        <h2 className="font-display mb-6 text-lg font-semibold text-ink">Dodojo</h2>
        <DodojoClient status={dodojoStatus} oauthError={dodojo === 'error'} dodojoUrl={dodojoBaseUrl()} />
      </div>
```

Le type de `supabase` (client `@supabase/ssr`) doit être accepté par `DodojoDb` (`SupabaseClient`). Si `tsc` refuse l'assignation à cause des génériques, typer `DodojoDb` en `Pick<SupabaseClient, 'from'>` dans `lib/dodojo/connection.ts` (les tests castent déjà via `unknown`) — jamais `any`.

- [ ] **Step 6: Ajouter le helper e2e de nettoyage**

En fin de `e2e/helpers/admin.ts` :

```ts
// RG-25 (issue #151) : garantit l'état « absent » de la section Dodojo.
export async function cleanupDodojoConnection(userId: string): Promise<void> {
  const { error } = await admin().from('dodojo_connections').delete().eq('user_id', userId);
  if (error) throw new Error(error.message);
}
```

- [ ] **Step 7: Écrire l'e2e**

Créer `e2e/dodojo.spec.ts` :

```ts
// e2e/dodojo.spec.ts
// RG-25 (issue #151) : le vrai parcours OAuth exige une session Dodojo dans le
// navigateur, impossible en CI ; il est recetté à la main sur la preview. Ici :
// l'état « absent » et le retour en erreur du callback.
import { test, expect } from '@playwright/test';
import { cleanupDodojoConnection, getUserIdByEmail } from './helpers/admin';

test.beforeAll(async () => {
  await cleanupDodojoConnection(await getUserIdByEmail(process.env.E2E_USER_EMAIL!));
});

test('profil : section Dodojo à l’état absent', async ({ page }) => {
  await page.goto('/profil');
  const section = page.getByRole('region', { name: 'Dodojo' });
  await expect(section.getByRole('button', { name: 'Connecter Dodojo' })).toBeVisible();
  await expect(section.getByRole('link', { name: 'Ouvrir Dodojo' })).toHaveAttribute('href', 'https://dodojo.vercel.app');
});

test('callback sans cookie OAuth → retour profil avec message', async ({ page }) => {
  await page.goto('/api/dodojo/callback?code=x&state=y');
  await expect(page).toHaveURL(/\/profil\?dodojo=error$/);
  await expect(page.getByRole('region', { name: 'Dodojo' }).getByRole('alert')).toHaveText(
    'Connexion à Dodojo annulée ou impossible.'
  );
});
```

Ne pas lancer cet e2e en local avant que la migration soit appliquée en prod (base partagée) ; il tourne en CI.

- [ ] **Step 8: Lancer la suite unitaire complète, le lint et le build**

Run: `npm run test:run && npm run lint && npm run build`
Expected : tout vert. `npm run build` vérifie aussi les types.

- [ ] **Step 9: Commit**

```bash
git add components/profil/DodojoClient.tsx components/profil/DodojoClient.test.tsx app/profil/page.tsx e2e/helpers/admin.ts e2e/dodojo.spec.ts
git commit -m "feat: add Dodojo section to profile page

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Variables d'environnement et documentation

**Files:**
- Modify: `.env.example`
- Modify: `docs/features/dodojo.md`
- Modify: `ADR.md`
- Modify: `CLAUDE.md` (racine)
- Modify: `lib/CLAUDE.md`

**Interfaces:** aucune (documentation).

- [ ] **Step 1: `.env.example`**

Ajouter en fin de fichier :

```
# Dodojo (issue #151, ADR-09) — Atrium est un client MCP OAuth 2.1 de Dodojo.
# DODOJO_TOKEN_ENC_KEY : clé AES-256-GCM des tokens Dodojo stockés en base,
# 32 octets en base64 :
#   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
# MÊME valeur en prod et en preview (elles partagent la base Supabase) : la
# changer rend toutes les connexions illisibles (état « à reconnecter »).
DODOJO_TOKEN_ENC_KEY=
# DODOJO_BASE_URL : optionnelle, défaut https://dodojo.vercel.app
DODOJO_BASE_URL=
```

- [ ] **Step 2: Corriger la fiche `docs/features/dodojo.md` avec le contrat réel**

Dans la section « Contrat Dodojo utilisé », remplacer la puce **Piège** et ajouter les puces suivantes :

```markdown
- **Piège :** `list_tasks` renvoie du **texte**, pas du JSON. Une ligne d'en-tête `Tâches du <AAAA-MM-JJ> — N active(s) sur M :`, puis une ligne par tâche `[x] <uuid> — titre` (ou `[ ]`), tiret U+2014 ; sous-tâches indentées de **2 espaces** ; suffixe optionnel ` · deadline HH:MM · EN RETARD` (séparateur U+00B7). Jour vide : `Aucune tâche pour le <date>.` Les tâches abandonnées n'apparaissent pas. Parsing par regex stricte sur le début de ligne (case + uuid), couvert par un test de contrat sur une sortie réelle enregistrée.
- `add_task` renvoie aussi du texte : `Tache ajoutee (id <uuid>) pour le <date>. …` (tâche) ou `Sous-tâche ajoutée (id <uuid>).` (sous-tâche). Titre ≤ 140 caractères comptés en `.length` JS. `parent_id` : tâche de premier niveau seulement (pas de sous-sous-tâche).
- « Aujourd'hui » = jour local de l'utilisateur dans Dodojo (`profiles.timezone`), pas le jour UTC.
- Transport MCP : JSON-RPC sans état, réponse JSON (ni SSE ni session). Token invalide ou expiré → 401 au corps vide.
- OAuth : client public (aucun secret), access token 1 h, refresh token **à rotation** (l'ancien renvoie `invalid_grant`). Le login Dodojo **ignore `next`** : l'utilisateur doit déjà être connecté à Dodojo dans son navigateur, d'où le texte d'aide de `/profil`.
```

Dans RG-25, remplacer « Un échec de refresh fait passer l'état à **à reconnecter**. » par :

```markdown
Seul un **refus définitif** du refresh (400 `invalid_grant` / `invalid_request`, ou tokens indéchiffrables) fait passer l'état à **à reconnecter** ; une panne passagère (5xx, 429, réseau) laisse l'état inchangé. Un refresh concurrent (cron + action utilisateur) ne doit jamais faire passer une connexion saine à « à reconnecter » : écriture conditionnelle sur l'ancien refresh token, relecture avant de conclure au refus.
```

Dans le tableau « Textes », ajouter :

```markdown
| Profil, état absent ou à reconnecter | « Connecte-toi d'abord à Dodojo dans ce navigateur, puis reviens ici. » + lien « Ouvrir Dodojo » |
| Profil, état à reconnecter | « Connexion Dodojo expirée. » + « Reconnecter » |
| Profil, état connecté | « Connecté à Dodojo. » + « Déconnecter » |
```

- [ ] **Step 3: `ADR.md` — prérequis de déploiement**

Ajouter une section après le dernier bloc « Prérequis de déploiement » :

```markdown
## Prérequis de déploiement — issue #151 (Dodojo)

1. **Migration `20261015120000_dodojo.sql`** appliquée en prod **avant** le déploiement et avant la CI e2e de la branche (`/profil` lit `dodojo_connections` ; les e2e tournent sur la base de prod) : `npx supabase db push --linked`. Additive (table + colonnes nullables).
2. **`DODOJO_TOKEN_ENC_KEY`** (32 octets base64) dans `.env.local` et dans Vercel **Production et Preview, même valeur** : prod et previews partagent la base, une connexion faite en preview doit rester lisible en prod. La changer fait passer toutes les connexions à « à reconnecter ».
3. **`DODOJO_BASE_URL`** (`https://dodojo.vercel.app`) dans Vercel Production et Preview (optionnelle : c'est aussi la valeur par défaut).
```

- [ ] **Step 4: `CLAUDE.md` racine**

Dans la section **Secrets**, ajouter la puce :

```markdown
- Dodojo (issue #151, ADR-09) : `DODOJO_TOKEN_ENC_KEY` (32 octets base64, chiffre les tokens OAuth en base ; **même valeur en prod et en preview**, base partagée) et `DODOJO_BASE_URL` (optionnelle, défaut `https://dodojo.vercel.app`).
```

Dans « Pièges et décisions non-évidentes », ajouter l'entrée :

```markdown
**Dodojo : client OAuth sans modifier Dodojo (issue #151, ADR-09)** — Atrium s'inscrit dynamiquement (RFC 7591) à **chaque** connexion, avec `redirect_uri = <origine de la requête>/api/dodojo/callback` (prod et previews sans configuration). Le verifier PKCE, le `state`, le `client_id` et la `redirect_uri` exacte voyagent dans le cookie `dodojo_oauth` **chiffré** (`httpOnly`, `sameSite: 'lax'` — le retour de Dodojo est une navigation GET cross-site, `strict` perdrait le cookie —, `path: /api/dodojo/callback`, 10 min). **Le login Dodojo ignore son paramètre `next`** : un utilisateur non connecté à Dodojo atterrit sur l'accueil de Dodojo et le flux s'arrête en silence ; d'où le texte d'aide « Connecte-toi d'abord à Dodojo… » sur `/profil`, seul contournement possible sans toucher Dodojo. Tous les échecs du callback renvoient sur `/profil?dodojo=error`, jamais une page d'erreur. Détail des modules : `lib/CLAUDE.md`.
```

Dans « Règles métier critiques », remplacer la ligne RG-24 à RG-26 par :

```markdown
- **RG-25** : en cours (#151) — connexion Dodojo depuis `/profil` livrée (PR a) ; envoi (PR b) et synchro retour RG-26 (PR c) à venir. Prérequis de déploiement : migration `20261015120000_dodojo.sql` et `DODOJO_TOKEN_ENC_KEY` (`ADR.md`).
- **RG-24, RG-26** (spécifiées, pas encore implémentées — fiches `docs/features/`) : découpage IA (RG-24), synchro retour Dodojo (RG-26).
```

- [ ] **Step 5: `lib/CLAUDE.md`**

Ajouter en fin de fichier :

```markdown
**Dodojo : modules, tokens chiffrés et refresh concurrent (RG-25, issue #151, ADR-09)** — `lib/crypto.ts` (AES-256-GCM, format `v1.<iv>.<ct>.<tag>`, IV aléatoire, tag de 16 octets imposé), `lib/dodojo/oauth.ts` (HTTP vers Dodojo : register, authorize, token, revoke ; cookie PKCE scellé), `lib/dodojo/connection.ts` (`getDodojoStatus`, `saveConnection`, `getValidAccessToken`), `lib/dodojo/shared.ts` (textes et `DodojoStatus`, **seul module Dodojo importable par un Client Component** : les autres importent `node:crypto`). Server Actions : `lib/dodojo-actions.ts` (`connectDodojo`, `disconnectDodojo`). **Toute requête sur `dodojo_connections` filtre `.eq('user_id', userId)`** : le même code tournera avec la clé service dans le cron (PR c), sans RLS. **Refresh** : Dodojo fait tourner le refresh token (l'ancien renvoie `invalid_grant`) ; `getValidAccessToken` écrit les nouveaux tokens **conditionnellement** (`.eq('refresh_token_enc', <ancien chiffré>)` — l'IV aléatoire fait du chiffré un numéro de version) et, sur `invalid_grant`, **relit la ligne** avant de conclure : si le refresh token a changé, un processus concurrent a gagné et on reprend ses tokens. Seul un refus définitif (400 `invalid_grant`/`invalid_request`, ou chiffré illisible) passe l'état à `reconnect` ; 5xx/429/réseau → `unavailable`, état inchangé. `getValidAccessToken` ne lève jamais. **Jamais de token, verifier ni chiffré dans un log** (tests dédiés). Le propriétaire peut lire son propre chiffré via PostgREST (RLS `for all`) : inutilisable sans la clé serveur, accepté — l'envoi et « Synchroniser maintenant » tournent sous sa session et doivent lire la ligne.
```

- [ ] **Step 6: Commit**

```bash
git add .env.example docs/features/dodojo.md ADR.md CLAUDE.md lib/CLAUDE.md
git commit -m "docs: document Dodojo connection contract and deployment prerequisites

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Fin de branche (contrôleur, pas un sous-agent)

Ordre imposé : la migration doit être en prod avant la CI e2e.

1. Demander à l'utilisateur de lancer `! npx supabase db push --linked` et d'attendre sa confirmation.
2. Donner à l'utilisateur les commandes des variables (génération de la clé, `.env.local`, `vercel env add` en Production et Preview avec la même valeur), et attendre sa confirmation.
3. `git push -u origin feat/dodojo-connection-151`, puis ouvrir la PR (`gh pr create`, corps terminé par la ligne d'attribution Claude Code), « Part of #151 » (l'issue reste ouverte jusqu'à la PR c).
4. Attendre la CI verte (`ci.yml` et `rls.yml`). En cas de job bloqué sur `npm ci`/`playwright install`, l'annuler et le relancer.
5. Recette manuelle sur la preview par l'utilisateur : connexion (déjà connecté à Dodojo), refus de consentement, déconnexion, reconnexion.
6. Merge en squash, puis suppression de la branche.
