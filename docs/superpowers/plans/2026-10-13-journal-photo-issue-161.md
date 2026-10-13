# Journal photo par carte (RG-23, issue #161) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter à l'inspecteur (Exposition et Panthéon) un onglet « Journal (n) » où l'utilisateur dépose, légende, consulte en plein écran et supprime jusqu'à 12 photos d'avancement par carte, stockées dans un bucket Supabase privé.

**Architecture:** Les métadonnées vivent dans la table `card_photos` (RLS propriétaire, trigger SQL de quota), les fichiers dans le bucket privé `card-journal` (`{user_id}/{card_id}/{photo_id}.webp`). Le navigateur compresse l'image (WebP, 1600 px), demande à une Server Action une **URL d'envoi signée** (statut et quota vérifiés), envoie le fichier directement à Storage, puis appelle une seconde Server Action qui **insère la ligne** (le trigger garantit le quota même en cas de requêtes concurrentes). La lecture passe par des URL signées d'une heure, générées côté serveur à l'ouverture de l'onglet. Supprimer une carte purge d'abord son dossier Storage, puis la ligne `cards`.

**Tech Stack:** Next.js 16 App Router (Server Components, Server Actions), React 19, TypeScript strict, Tailwind v4, Supabase (Postgres, RLS, Storage), Vitest + Testing Library (jsdom), Playwright.

**Spec:** `docs/features/journal-photo.md` (fait foi) · RG-23 dans `SPECS_FONCTIONNELLES.md` · ADR-10 dans `ADR.md` · issue #161.

**Décisions prises avant le plan (session du 2026-10-13) :**
- **Date affichée dans la visionneuse = date d'ajout** (`created_at`, « Ajoutée le 13 octobre 2026 »), pas la date de prise de vue : la compression par canvas efface l'EXIF. La fiche est corrigée (Task 11).
- **Envoi en deux temps, ligne insérée APRÈS l'envoi** : `preparePhotoUpload` (garde statut + pré-contrôle quota → URL d'envoi signée, aucune ligne créée) puis `addPhoto` (insert de la ligne). Aucune ligne « en attente » à nettoyer : un envoi interrompu ne laisse au pire qu'un objet orphelin dans le dossier de la carte, que la purge à la suppression de la carte efface (elle liste le **dossier**, pas les lignes). Si l'insert échoue, `addPhoto` supprime l'objet envoyé.
- **Quota garanti en SQL** : trigger `before insert` avec verrou consultatif par carte (`pg_advisory_xact_lock`), qui lève `card_photos_quota_exceeded` à partir de 12 lignes. Le pré-contrôle de `preparePhotoUpload` ne sert qu'à éviter un envoi inutile.
- **URL signées de lecture : 1 h** (`SIGNED_URL_TTL_S = 3600`). Le service worker les sert déjà en `NetworkOnly` (règle sur l'origine Supabase dans `app/sw.ts`) : aucune photo n'est mise en cache.
- **Repli JPEG** : si le navigateur n'encode pas le WebP (`canvas.toBlob` renvoie un autre type, ex. anciens Safari), la photo est encodée en JPEG (`.jpg`). Le bucket accepte `image/webp` et `image/jpeg` (2 Mo max par objet).
- **« Progression par vignette » = étape en cours par vignette** (« Compression… », « Envoi… », « Enregistrement… »), pas un pourcentage d'octets : `uploadToSignedUrl` n'expose pas de progression, et une photo compressée pèse 200 à 400 Ko. Envois **séquentiels** (un à la fois).
- **Statut DECK** : refusé côté serveur par `guardJournalCard` avec « Cette carte est en Réserve : son journal est gelé. » (texte absent de la fiche, ajouté). La lecture (`listCardPhotos`) n'est pas gardée : lire n'est pas une interaction de progression.
- **Compte de photos** transmis par les pages sous forme de map `photoCountById` (même patron que `dormantDaysById`, #160) : aucune fixture `Card` existante ne change.
- **Policy `card_photos`** : le `with check` exige aussi que la carte appartienne à l'utilisateur, sinon B pourrait rattacher une ligne à la carte de A en posant son propre `user_id`.

## Global Constraints

- Branche `feat/photo-journal-161`, jamais de commit sur `main`, jamais de merge avant CI verte.
- Commits `type: description` (anglais), chaque message se termine par la ligne `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- TypeScript strict, aucun `any`. Jamais de `try/catch` vide : toute erreur capturée est loggée ou affichée.
- Valeurs exactes : **12 photos max** par carte, légende **≤ 280 caractères**, **1600 px** max sur le grand côté, bucket **`card-journal` privé**, URL signées **3600 s**.
- Statuts : ajout, légende et suppression en `HAND` **et** `ARCHIVED`, **jamais en `DECK`**, vérifié côté serveur.
- Textes UI exacts (fiche) : « Supprimer la photo ? » / « Elle sera définitivement effacée. » / « Supprimer » / « Annuler » ; « {n} photo(s) non envoyée(s). » ; « Format non pris en charge — utilise JPEG, PNG ou WebP. » ; « 12 photos max — {n} ignorées » ; « Aucune photo. Garde une trace de l'avancement. » ; ajout au corps de la confirmation de suppression de carte « …ainsi que ses {n} photos du journal. » ; bouton « Ajouter des photos » ; onglets « Quêtes » et « Journal (n) ».
- `<input type="file" accept="image/*" multiple>` **sans** attribut `capture`.
- `SUPABASE_SECRET_KEY` jamais côté client ; le navigateur n'envoie que via un jeton d'URL signée émis par le serveur.
- Toute fonction exportée d'un module `'use server'` est un endpoint public : helpers dans des modules ordinaires (`lib/journal.ts`, `lib/journal-storage.ts`).
- Mobile-first Tailwind, cibles tactiles ≥ 44 px (`min-h-11`), animations sous `motion-safe:` uniquement.
- Tests composants avec timers : `fireEvent`, jamais `userEvent`.
- Les e2e tournent contre la base Supabase **de prod** (partagée) : la migration doit y être appliquée avant la CI e2e de la branche (Task 1, Step 6).

## Review Focus

1. **Deux envois concurrents qui franchissent le quota** (deux onglets, ou une 12e photo envoyée pendant qu'une autre s'enregistre) : la 13e ligne doit être refusée, et son objet supprimé. Couvert par le test du trigger (Task 1) et le test `addPhoto` « quota dépassé → objet supprimé » (Task 3).
2. **Suppression d'une carte en `HAND` via un appel direct à `deleteCard`** : le journal ne doit jamais être purgé avant le refus RG-06. Test Task 4 « carte HAND → aucune purge ».
3. **Image que le navigateur ne décode pas (HEIC sur Chrome desktop) mélangée à une image valide** : la valide part, l'autre est retirée avec le toast de format, sans vignette en erreur. Tests Task 6 (orchestration) et Task 7 (composant), e2e Task 10.
4. **Sélection qui dépasse le quota restant** (10 photos, 5 choisies) : 2 envoyées, toast « 12 photos max — 3 ignorées ». Tests Task 2 (`splitSelection`) et Task 7.
5. **Escape pendant la confirmation de suppression d'une photo** : il doit fermer la confirmation seulement, pas la visionneuse ; les flèches tapées dans la légende ne doivent pas changer de photo. Tests Task 8.

---

### Task 1: Migration `card_photos` + bucket `card-journal` + tests d'isolation RLS

**Files:**
- Create: `supabase/migrations/20261013180000_card_journal.sql`
- Modify: `lib/__tests__/rls.integration.test.ts` (nouveau `describe` en fin de fichier)

**Interfaces:**
- Produces: table `public.card_photos` (`id uuid`, `card_id uuid`, `user_id uuid`, `storage_path text unique`, `caption text`, `width int`, `height int`, `created_at timestamptz`) ; exception SQL dont le message contient `card_photos_quota_exceeded` ; bucket privé `card-journal`, objets sous `{auth.uid()}/…`.

Le poste de dev n'a pas de stack Supabase locale (ni Docker, ni `supabase/config.toml`) : le SQL et les tests d'isolation sont validés par le job CI `rls-db` (`.github/workflows/rls.yml`, déclenché par tout changement sous `supabase/**`). Les tests s'auto-skippent en local.

- [ ] **Step 1: Créer la branche**

```bash
git checkout main && git pull && git checkout -b feat/photo-journal-161
```

- [ ] **Step 2: Écrire les tests d'isolation (ils échoueront en CI tant que la migration n'existe pas)**

Ajouter en fin de `lib/__tests__/rls.integration.test.ts` :

```ts
describe.skipIf(!RUN)('RLS card_photos + bucket card-journal (RG-23, issue #161)', () => {
  let userA: { id: string; client: SupabaseClient };
  let userB: { id: string; client: SupabaseClient };
  let cardId: string;
  let path: string;

  beforeAll(async () => {
    userA = await makeUser(`photo-a-${Date.now()}@test.local`);
    userB = await makeUser(`photo-b-${Date.now()}@test.local`);
    const { data: card, error: cardError } = await userA.client
      .from('cards')
      .insert({
        user_id: userA.id,
        status: 'HAND',
        type: 'METAL',
        rarity: 'SR',
        hp: 10,
        image_prompt_base: 'a metal creature',
        name_base: 'Carte photo de A',
        lore_base: 'lore',
        attack_1_name: 'Coup',
        attack_1_dmg: 10,
      })
      .select()
      .single();
    if (cardError || !card) throw new Error(cardError?.message ?? 'card insert failed');
    cardId = card.id;
    path = `${userA.id}/${cardId}/photo-1.webp`;

    const { error: uploadError } = await userA.client.storage
      .from('card-journal')
      .upload(path, new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' }), { contentType: 'image/webp' });
    if (uploadError) throw new Error(uploadError.message);

    const { error: rowError } = await userA.client
      .from('card_photos')
      .insert({ card_id: cardId, user_id: userA.id, storage_path: path, width: 10, height: 10 });
    if (rowError) throw new Error(rowError.message);
  });

  afterAll(async () => {
    const a = admin();
    const { data: objects } = await a.storage.from('card-journal').list(`${userA.id}/${cardId}`);
    const paths = (objects ?? []).map(o => `${userA.id}/${cardId}/${o.name}`);
    if (paths.length > 0) await a.storage.from('card-journal').remove(paths);
    await a.from('cards').delete().eq('user_id', userA.id);
    await a.auth.admin.deleteUser(userA.id);
    await a.auth.admin.deleteUser(userB.id);
  });

  it('A lit sa photo via une URL signée', async () => {
    const { data, error } = await userA.client.storage.from('card-journal').createSignedUrl(path, 60);
    expect(error).toBeNull();
    const res = await fetch(data!.signedUrl);
    expect(res.status).toBe(200);
  });

  it("l'URL publique non signée ne sert pas la photo (bucket privé)", async () => {
    const res = await fetch(`${URL}/storage/v1/object/public/card-journal/${path}`);
    expect(res.ok).toBe(false);
  });

  it("B ne peut ni télécharger ni signer la photo de A", async () => {
    const download = await userB.client.storage.from('card-journal').download(path);
    expect(download.error).not.toBeNull();
    const signed = await userB.client.storage.from('card-journal').createSignedUrl(path, 60);
    expect(signed.data?.signedUrl).toBeUndefined();
  });

  it('B ne peut pas écrire dans le dossier de A', async () => {
    const { error } = await userB.client.storage
      .from('card-journal')
      .upload(`${userA.id}/${cardId}/intrus.webp`, new Blob([new Uint8Array([9])], { type: 'image/webp' }), {
        contentType: 'image/webp',
      });
    expect(error).not.toBeNull();
  });

  it('B ne lit pas les lignes card_photos de A', async () => {
    const { data } = await userB.client.from('card_photos').select('*').eq('card_id', cardId);
    expect(data).toEqual([]);
  });

  it('B ne peut pas rattacher une photo à la carte de A, même avec son propre user_id', async () => {
    const { error } = await userB.client
      .from('card_photos')
      .insert({ card_id: cardId, user_id: userB.id, storage_path: `${userB.id}/${cardId}/x.webp` });
    expect(error).not.toBeNull();
  });

  it('le trigger refuse la 13e photo (quota RG-23)', async () => {
    // 1 ligne posée en beforeAll : on en ajoute 11 pour atteindre 12.
    const rows = Array.from({ length: 11 }, (_, i) => ({
      card_id: cardId,
      user_id: userA.id,
      storage_path: `${userA.id}/${cardId}/quota-${i}.webp`,
    }));
    const { error: fillError } = await userA.client.from('card_photos').insert(rows);
    expect(fillError).toBeNull();

    const { error } = await userA.client
      .from('card_photos')
      .insert({ card_id: cardId, user_id: userA.id, storage_path: `${userA.id}/${cardId}/quota-13.webp` });
    expect(error?.message).toContain('card_photos_quota_exceeded');
  });
});
```

- [ ] **Step 3: Écrire la migration**

Créer `supabase/migrations/20261013180000_card_journal.sql` :

```sql
-- supabase/migrations/20261013180000_card_journal.sql
-- RG-23 / ADR-10 (issue #161) : journal photo par carte.
-- Fichiers dans le bucket PRIVÉ card-journal ({user_id}/{card_id}/{photo_id}.webp|.jpg),
-- lus par URL signées générées côté serveur. Métadonnées ici, RLS propriétaire.

create table public.card_photos (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id),
  storage_path text not null unique,
  caption text check (char_length(caption) <= 280),
  width integer check (width > 0),
  height integer check (height > 0),
  created_at timestamptz not null default now()
);

create index card_photos_card_id_created_at_idx on public.card_photos (card_id, created_at);

alter table public.card_photos enable row level security;

-- Comme cards, plus : la carte visée doit appartenir à l'utilisateur. Sans ce
-- exists, B pourrait rattacher une ligne à la carte de A en posant son user_id.
create policy "card_photos_owner_all" on public.card_photos
  for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.cards c where c.id = card_id and c.user_id = auth.uid())
  );

-- Quota RG-23 : 12 photos max par carte, garanti ici et pas seulement dans la
-- Server Action (deux envois concurrents passeraient un simple count). Le
-- verrou consultatif sérialise les inserts d'une même carte jusqu'au commit.
create or replace function public.enforce_card_photos_quota()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.card_id::text, 0));
  if (select count(*) from public.card_photos where card_id = new.card_id) >= 12 then
    raise exception 'card_photos_quota_exceeded' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger card_photos_quota
  before insert on public.card_photos
  for each row execute function public.enforce_card_photos_quota();

-- Bucket PRIVÉ (contrairement à card-art, ADR-08) : les photos peuvent montrer
-- l'intérieur d'un logement. 2 Mo max : une photo compressée (1600 px) pèse
-- 200 à 400 Ko. JPEG = repli des navigateurs qui n'encodent pas le WebP.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-journal', 'card-journal', false, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

-- Chaque utilisateur n'accède qu'à son dossier {auth.uid()}/…
create policy "card_journal_owner_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'card-journal' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "card_journal_owner_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'card-journal' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "card_journal_owner_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'card-journal' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'card-journal' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "card_journal_owner_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'card-journal' and (storage.foldername(name))[1] = (select auth.uid())::text);
```

- [ ] **Step 4: Vérifier que les tests s'auto-skippent en local**

Run: `npx vitest run lib/__tests__/rls.integration.test.ts`
Expected: toutes les suites `skipped`, aucun échec.

- [ ] **Step 5: Commit, push et vérifier le job `rls-db`**

```bash
git add supabase/migrations/20261013180000_card_journal.sql lib/__tests__/rls.integration.test.ts docs/superpowers/plans/2026-10-13-journal-photo-issue-161.md
git commit -m "feat: card_photos table and private card-journal bucket (RG-23)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -u origin feat/photo-journal-161
gh run list --workflow=rls.yml --branch feat/photo-journal-161 --limit 1
```

Le job ne part que sur une PR : ouvrir la PR en brouillon (`gh pr create --draft --fill`), puis `gh run watch` sur le run `RLS DB`. Expected : job vert, les 7 nouveaux tests passent. S'il reste bloqué à `npm ci` ou `supabase start`, annuler et relancer (CI capricieuse connue).

- [ ] **Step 6: Faire appliquer la migration en prod (action de l'utilisateur)**

L'agent n'applique jamais de migration en prod lui-même. Demander à l'utilisateur :

```
! npx supabase db push --linked
! npx supabase migration list --linked
```

Expected : `20261013180000` a une valeur dans la colonne **Remote**. La migration est additive (nouvelle table, nouveau bucket) : l'appliquer avant la fusion n'a aucun effet sur le code en prod. Sans elle, la CI e2e de la branche échoue (Task 10).

---

### Task 2: Helpers purs `lib/journal.ts` + type `JournalPhoto`

**Files:**
- Create: `lib/journal.ts`
- Create: `lib/journal.test.ts`
- Modify: `types/index.ts` (ajout en fin de fichier)

**Interfaces:**
- Produces (`lib/journal.ts`) : `JOURNAL_BUCKET = 'card-journal'`, `MAX_PHOTOS = 12`, `CAPTION_MAX = 280`, `MAX_PHOTO_EDGE = 1600`, `SIGNED_URL_TTL_S = 3600`, `type PhotoFormat = 'webp' | 'jpeg'`, `PHOTO_FORMATS`, `JOURNAL_MESSAGES` (clés `frozen`, `notFound`, `photoNotFound`, `quota`, `captionTooLong`, `invalid`, `unsupportedFormat`, `empty`, `db`, `storage`, `purge`, `network`), `class UnsupportedImageError`, `quotaIgnoredMessage(ignored: number): string`, `failedUploadsMessage(n: number): string`, `splitSelection(selected: number, current: number): { accepted: number; ignored: number }`, `cardFolder(userId: string, cardId: string): string`, `photoPath(userId: string, cardId: string, photoId: string, format: PhotoFormat): string`, `normalizeCaption(raw: string): { caption: string | null } | { error: string }`, `fitWithin(width: number, height: number, maxEdge?: number): { width: number; height: number }`, `countPhotosByCard(rows: { card_id: string }[]): Record<string, number>`, `deleteCardDescription(photoCount: number): string`, `formatAddedOn(iso: string): string`.
- Produces (`types/index.ts`) : `interface JournalPhoto { id: string; card_id: string; caption: string | null; width: number | null; height: number | null; created_at: string; url: string }`.

- [ ] **Step 1: Écrire les tests**

Créer `lib/journal.test.ts` :

```ts
// lib/journal.test.ts
// Journal photo (RG-23, issue #161) — helpers purs.
import { describe, it, expect } from 'vitest';
import {
  MAX_PHOTOS, CAPTION_MAX, JOURNAL_MESSAGES, splitSelection, quotaIgnoredMessage, failedUploadsMessage,
  photoPath, cardFolder, normalizeCaption, fitWithin, countPhotosByCard, deleteCardDescription, formatAddedOn,
} from './journal';

describe('splitSelection — quota de 12 (RG-23)', () => {
  it('journal vide, 3 choisies → 3 acceptées', () => {
    expect(splitSelection(3, 0)).toEqual({ accepted: 3, ignored: 0 });
  });
  it('10 en place, 5 choisies → 2 acceptées, 3 ignorées', () => {
    expect(splitSelection(5, 10)).toEqual({ accepted: 2, ignored: 3 });
  });
  it('journal plein → tout est ignoré', () => {
    expect(splitSelection(4, MAX_PHOTOS)).toEqual({ accepted: 0, ignored: 4 });
  });
  it('compte courant au-delà du quota → jamais de valeur négative', () => {
    expect(splitSelection(2, 14)).toEqual({ accepted: 0, ignored: 2 });
  });
});

describe('textes', () => {
  it('quota dépassé', () => {
    expect(quotaIgnoredMessage(3)).toBe('12 photos max — 3 ignorées');
  });
  it('envois en échec', () => {
    expect(failedUploadsMessage(2)).toBe('2 photo(s) non envoyée(s).');
  });
  it('journal vide et format illisible', () => {
    expect(JOURNAL_MESSAGES.empty).toBe("Aucune photo. Garde une trace de l'avancement.");
    expect(JOURNAL_MESSAGES.unsupportedFormat).toBe('Format non pris en charge — utilise JPEG, PNG ou WebP.');
  });
});

describe('chemins Storage', () => {
  it('dossier {user}/{card}', () => {
    expect(cardFolder('u1', 'c1')).toBe('u1/c1');
  });
  it('webp → .webp, jpeg → .jpg', () => {
    expect(photoPath('u1', 'c1', 'p1', 'webp')).toBe('u1/c1/p1.webp');
    expect(photoPath('u1', 'c1', 'p1', 'jpeg')).toBe('u1/c1/p1.jpg');
  });
});

describe('normalizeCaption', () => {
  it('rogne les espaces', () => {
    expect(normalizeCaption('  Mur porteur  ')).toEqual({ caption: 'Mur porteur' });
  });
  it('vide ou blanc → null (légende optionnelle)', () => {
    expect(normalizeCaption('   ')).toEqual({ caption: null });
  });
  it('280 caractères → accepté', () => {
    expect(normalizeCaption('a'.repeat(CAPTION_MAX))).toEqual({ caption: 'a'.repeat(CAPTION_MAX) });
  });
  it('281 caractères → refusé', () => {
    expect(normalizeCaption('a'.repeat(CAPTION_MAX + 1))).toEqual({ error: JOURNAL_MESSAGES.captionTooLong });
  });
  it('compte les caractères comme Postgres char_length (un emoji = 1)', () => {
    expect(normalizeCaption('🪵'.repeat(CAPTION_MAX))).toEqual({ caption: '🪵'.repeat(CAPTION_MAX) });
  });
});

describe('fitWithin — 1600 px sur le grand côté', () => {
  it('paysage 4000×3000 → 1600×1200', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
  });
  it('portrait 3000×4000 → 1200×1600', () => {
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 });
  });
  it('déjà plus petite → inchangée (jamais agrandie)', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
  it('panorama extrême → jamais 0 px', () => {
    expect(fitWithin(20000, 5)).toEqual({ width: 1600, height: 1 });
  });
});

describe('countPhotosByCard', () => {
  it('compte par carte', () => {
    expect(countPhotosByCard([{ card_id: 'a' }, { card_id: 'b' }, { card_id: 'a' }])).toEqual({ a: 2, b: 1 });
  });
  it('aucune ligne → map vide', () => {
    expect(countPhotosByCard([])).toEqual({});
  });
});

describe('deleteCardDescription — confirmation de suppression de carte', () => {
  it('sans photo → texte d’origine', () => {
    expect(deleteCardDescription(0)).toBe('Cette action est définitive. La carte et sa progression seront perdues.');
  });
  it('1 photo → singulier', () => {
    expect(deleteCardDescription(1)).toBe(
      'Cette action est définitive. La carte et sa progression seront perdues, ainsi que sa photo du journal.'
    );
  });
  it('n photos → « ainsi que ses n photos du journal. »', () => {
    expect(deleteCardDescription(4)).toBe(
      'Cette action est définitive. La carte et sa progression seront perdues, ainsi que ses 4 photos du journal.'
    );
  });
});

describe('formatAddedOn — date d’ajout (pas la date de prise de vue)', () => {
  it('date ISO → « Ajoutée le 13 octobre 2026 » (heure de Paris)', () => {
    expect(formatAddedOn('2026-10-13T10:00:00Z')).toBe('Ajoutée le 13 octobre 2026');
  });
  it('minuit UTC passé à Paris → jour de Paris', () => {
    expect(formatAddedOn('2026-10-13T22:30:00Z')).toBe('Ajoutée le 14 octobre 2026');
  });
  it('date illisible → chaîne vide', () => {
    expect(formatAddedOn('pas une date')).toBe('');
  });
});
```

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run lib/journal.test.ts`
Expected: FAIL, `Failed to resolve import "./journal"`.

- [ ] **Step 3: Implémenter `lib/journal.ts`**

```ts
// lib/journal.ts
// Journal photo (RG-23, issue #161, ADR-10) — constantes, textes et calculs
// purs, importables côté client comme côté serveur. Les accès Supabase vivent
// dans lib/journal-storage.ts (serveur) et lib/journal-actions.ts.

export const JOURNAL_BUCKET = 'card-journal';
export const MAX_PHOTOS = 12;
export const CAPTION_MAX = 280;
export const MAX_PHOTO_EDGE = 1600;
export const SIGNED_URL_TTL_S = 3600;

export type PhotoFormat = 'webp' | 'jpeg';
export const PHOTO_FORMATS: readonly PhotoFormat[] = ['webp', 'jpeg'];

export const JOURNAL_MESSAGES = {
  frozen: 'Cette carte est en Réserve : son journal est gelé.',
  notFound: 'Carte introuvable.',
  photoNotFound: 'Photo introuvable.',
  quota: `${MAX_PHOTOS} photos max atteint.`,
  captionTooLong: `Légende limitée à ${CAPTION_MAX} caractères.`,
  invalid: 'Photo invalide.',
  unsupportedFormat: 'Format non pris en charge — utilise JPEG, PNG ou WebP.',
  empty: "Aucune photo. Garde une trace de l'avancement.",
  db: 'Erreur base de données',
  storage: 'Erreur de stockage — réessaie.',
  purge: 'Impossible de supprimer les photos du journal — réessaie.',
  network: 'Journal indisponible — réessaie.',
} as const;

/** Levée par la compression quand le navigateur ne sait pas décoder l'image (ex. HEIC sur Chrome desktop). */
export class UnsupportedImageError extends Error {
  constructor(fileName: string) {
    super(`Unsupported image: ${fileName}`);
    this.name = 'UnsupportedImageError';
  }
}

export function quotaIgnoredMessage(ignored: number): string {
  return `${MAX_PHOTOS} photos max — ${ignored} ignorées`;
}

export function failedUploadsMessage(n: number): string {
  return `${n} photo(s) non envoyée(s).`;
}

/** Tronque une sélection au quota restant (RG-23). */
export function splitSelection(selected: number, current: number): { accepted: number; ignored: number } {
  const remaining = Math.max(0, MAX_PHOTOS - current);
  const accepted = Math.min(selected, remaining);
  return { accepted, ignored: selected - accepted };
}

export function cardFolder(userId: string, cardId: string): string {
  return `${userId}/${cardId}`;
}

export function photoPath(userId: string, cardId: string, photoId: string, format: PhotoFormat): string {
  return `${cardFolder(userId, cardId)}/${photoId}.${format === 'jpeg' ? 'jpg' : 'webp'}`;
}

/** Légende optionnelle ≤ 280 caractères, comptés comme char_length de Postgres (points de code). */
export function normalizeCaption(raw: string): { caption: string | null } | { error: string } {
  const trimmed = raw.trim();
  if (Array.from(trimmed).length > CAPTION_MAX) return { error: JOURNAL_MESSAGES.captionTooLong };
  return { caption: trimmed === '' ? null : trimmed };
}

/** Dimensions réduites à maxEdge sur le grand côté, jamais agrandies, jamais 0. */
export function fitWithin(width: number, height: number, maxEdge: number = MAX_PHOTO_EDGE): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };
  const scale = maxEdge / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function countPhotosByCard(rows: { card_id: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.card_id] = (counts[row.card_id] ?? 0) + 1;
  return counts;
}

/** Corps de la confirmation de suppression d'une carte (Réserve, Panthéon). */
export function deleteCardDescription(photoCount: number): string {
  const base = 'Cette action est définitive. La carte et sa progression seront perdues';
  if (photoCount <= 0) return `${base}.`;
  if (photoCount === 1) return `${base}, ainsi que sa photo du journal.`;
  return `${base}, ainsi que ses ${photoCount} photos du journal.`;
}

const ADDED_ON = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' });

/** Date d'ajout affichée dans la visionneuse (la compression efface la date EXIF). */
export function formatAddedOn(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `Ajoutée le ${ADDED_ON.format(date)}`;
}
```

Ajouter en fin de `types/index.ts` :

```ts
/** Photo du journal d'une carte (RG-23), avec son URL signée de lecture. */
export interface JournalPhoto {
  id: string;
  card_id: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  created_at: string;
  /** URL signée (SIGNED_URL_TTL_S), générée côté serveur — jamais stockée. */
  url: string;
}
```

- [ ] **Step 4: Lancer les tests**

Run: `npx vitest run lib/journal.test.ts`
Expected: PASS (tous). Si `formatAddedOn` renvoie un format différent (ICU de Node réduit), vérifier `node -p "process.versions.icu"` ; Node 22 embarque l'ICU complète.

- [ ] **Step 5: Commit**

```bash
git add lib/journal.ts lib/journal.test.ts types/index.ts
git commit -m "feat: photo journal pure helpers and texts (RG-23)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Server Actions du journal (`lib/journal-storage.ts`, `lib/journal-actions.ts`)

**Files:**
- Modify: `lib/__tests__/supabase-mock.ts` (ajout d'un faux `storage`)
- Modify: `lib/auth-user.ts` (renvoie aussi `userId`)
- Modify: `lib/auth-user.test.ts:15`
- Create: `lib/journal-storage.ts`
- Create: `lib/journal-actions.ts`
- Create: `lib/journal-actions.test.ts`

**Interfaces:**
- Consumes: tout `lib/journal.ts` (Task 2) ; `touchCardActivity(supabase, cardId)` et `type ServerSupabase` de `lib/quest-guards.ts`.
- Produces (`lib/auth-user.ts`) : `getUserOrError(supabase): Promise<{ error: string; userId?: undefined } | { error?: undefined; userId: string }>`.
- Produces (`lib/journal-storage.ts`) : `type PhotoRow`, `PHOTO_COLUMNS`, `guardJournalCard(supabase, cardId): Promise<{ error?: string }>`, `signPhotos(supabase, rows: PhotoRow[]): Promise<{ photos: JournalPhoto[] } | { error: string }>`, `purgeCardPhotos(supabase, userId, cardId): Promise<{ error?: string }>`.
- Produces (`lib/journal-actions.ts`, `'use server'`) :
  - `listCardPhotos(cardId: string): Promise<{ photos: JournalPhoto[] } | { error: string }>`
  - `preparePhotoUpload(cardId: string, format: PhotoFormat): Promise<{ photoId: string; path: string; token: string } | { error: string }>`
  - `addPhoto(cardId: string, photoId: string, format: PhotoFormat, width: number, height: number): Promise<{ error?: string }>`
  - `updatePhotoCaption(photoId: string, cardId: string, caption: string): Promise<{ error?: string }>`
  - `deletePhoto(photoId: string, cardId: string): Promise<{ error?: string }>`
- Produces (mock) : option `storage?: Partial<Record<StorageMethod, QueryResult[]>>`, propriétés `storage` et `_bucket` sur le client mocké.

- [ ] **Step 1: Étendre le mock Supabase avec Storage**

Dans `lib/__tests__/supabase-mock.ts`, ajouter après `MockSupabaseOptions` (et la propriété dans le type) :

```ts
export type StorageMethod = 'createSignedUploadUrl' | 'createSignedUrls' | 'remove' | 'list';
const STORAGE_METHODS: readonly StorageMethod[] = ['createSignedUploadUrl', 'createSignedUrls', 'remove', 'list'];

// Réponse quand la file d'une méthode Storage est vide : succès vide.
const STORAGE_DEFAULTS: Record<StorageMethod, QueryResult> = {
  createSignedUploadUrl: { data: { signedUrl: 'https://storage.test/upload', token: 'upload-token', path: '' }, error: null },
  createSignedUrls: { data: [], error: null },
  remove: { data: [], error: null },
  list: { data: [], error: null },
};
```

Dans `MockSupabaseOptions`, ajouter :

```ts
  /** Files FIFO par méthode Storage (tous buckets confondus) ; file vide → STORAGE_DEFAULTS. */
  storage?: Partial<Record<StorageMethod, QueryResult[]>>;
```

Dans `makeSupabase`, avant le `return` :

```ts
  const storageQueues = Object.fromEntries(
    STORAGE_METHODS.map(m => [m, [...(opts.storage?.[m] ?? [])]])
  ) as Record<StorageMethod, QueryResult[]>;
  const bucket = Object.fromEntries(
    STORAGE_METHODS.map(m => [m, vi.fn(async () => storageQueues[m].shift() ?? STORAGE_DEFAULTS[m])])
  ) as Record<StorageMethod, ReturnType<typeof vi.fn>>;
  const storage = { from: vi.fn(() => bucket) };
```

et compléter l'objet retourné :

```ts
  return {
    from,
    auth,
    storage,
    /** Méthodes Storage partagées par tous les buckets — pour asserter les appels (ex. remove). */
    _bucket: bucket,
    /** Builder partagé — pour asserter les appels de chaîne (ex. eq('status','DECK')). */
    _builder: builder,
    /** Nombre de réponses non consommées (0 attendu si le flux est complet). */
    remaining: () => queue.length,
  };
```

- [ ] **Step 2: `getUserOrError` renvoie l'id de l'utilisateur**

Remplacer le corps de `lib/auth-user.ts` (garder l'en-tête) :

```ts
import type { createClient } from '@/lib/supabase/server';

export async function getUserOrError(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<{ error: string; userId?: undefined } | { error?: undefined; userId: string }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Non authentifié' };
  return { userId: user.id };
}
```

Dans `lib/auth-user.test.ts`, remplacer l'attente du premier test :

```ts
  it('session présente → id de l’utilisateur', async () => {
    const client = makeSupabase({ user: { id: 'user-1' } });

    expect(await getUserOrError(client as unknown as Client)).toEqual({ userId: 'user-1' });
  });
```

Run: `npx tsc --noEmit && npx vitest run lib/auth-user.test.ts`
Expected: aucun erreur de type (les appelants font tous `if (auth.error) return { error: auth.error };`), test PASS.

- [ ] **Step 3: Écrire les tests des Server Actions**

Créer `lib/journal-actions.test.ts` :

```ts
// lib/journal-actions.test.ts
// Server Actions du journal photo (RG-23, issue #161). La requête de garde
// (statut de la carte) est la première réponse de la file du mock.
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import {
  listCardPhotos, preparePhotoUpload, addPhoto, updatePhotoCaption, deletePhoto,
} from './journal-actions';
import { JOURNAL_MESSAGES } from './journal';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

const USER = { id: 'user-1' };
const CARD = 'card-1';
const PHOTO = '11111111-2222-4333-8444-555555555555';

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('surface', () => {
  it("n'exporte que les 5 Server Actions du journal (aucun helper)", async () => {
    const mod = await import('./journal-actions');
    expect(Object.keys(mod).sort()).toEqual([
      'addPhoto', 'deletePhoto', 'listCardPhotos', 'preparePhotoUpload', 'updatePhotoCaption',
    ]);
  });
});

describe('listCardPhotos', () => {
  it('ordre chronologique, URL signées 1 h, objet manquant écarté', async () => {
    const rows = [
      { id: 'p1', card_id: CARD, storage_path: 'user-1/card-1/p1.webp', caption: null, width: 10, height: 10, created_at: '2026-10-01T00:00:00Z' },
      { id: 'p2', card_id: CARD, storage_path: 'user-1/card-1/p2.webp', caption: 'Mur', width: 10, height: 10, created_at: '2026-10-02T00:00:00Z' },
    ];
    const client = makeSupabase({
      user: USER,
      responses: [{ data: rows, error: null }],
      storage: {
        createSignedUrls: [{
          data: [
            { path: 'user-1/card-1/p1.webp', signedUrl: 'https://s/p1', error: null },
            { path: 'user-1/card-1/p2.webp', signedUrl: '', error: 'Object not found' },
          ],
          error: null,
        }],
      },
    });
    useSupabase(client);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await listCardPhotos(CARD);

    expect(res).toEqual({
      photos: [{ id: 'p1', card_id: CARD, caption: null, width: 10, height: 10, created_at: '2026-10-01T00:00:00Z', url: 'https://s/p1' }],
    });
    expect(client._builder.order).toHaveBeenCalledWith('created_at', { ascending: true });
    expect(client.storage.from).toHaveBeenCalledWith('card-journal');
    expect(client._bucket.createSignedUrls).toHaveBeenCalledWith(['user-1/card-1/p1.webp', 'user-1/card-1/p2.webp'], 3600);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('journal vide → aucune signature demandée', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: [], error: null }] });
    useSupabase(client);

    expect(await listCardPhotos(CARD)).toEqual({ photos: [] });
    expect(client._bucket.createSignedUrls).not.toHaveBeenCalled();
  });

  it('erreur DB → message, jamais une liste vide', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: null, error: { message: 'boom' } }] });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await listCardPhotos(CARD)).toEqual({ error: JOURNAL_MESSAGES.db });
  });

  it('sans session → « Non authentifié »', async () => {
    useSupabase(makeSupabase({ user: null }));
    expect(await listCardPhotos(CARD)).toEqual({ error: 'Non authentifié' });
  });
});

describe('preparePhotoUpload', () => {
  it('carte HAND sous le quota → URL d’envoi signée sur {user}/{card}/{id}.webp', async () => {
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(PHOTO);
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'HAND' }, error: null }, { count: 3, error: null }],
      storage: { createSignedUploadUrl: [{ data: { signedUrl: 'https://s/u', token: 'tok', path: 'x' }, error: null }] },
    });
    useSupabase(client);

    const res = await preparePhotoUpload(CARD, 'webp');

    expect(res).toEqual({ photoId: PHOTO, path: `user-1/card-1/${PHOTO}.webp`, token: 'tok' });
    expect(client._bucket.createSignedUploadUrl).toHaveBeenCalledWith(`user-1/card-1/${PHOTO}.webp`);
  });

  it('carte ARCHIVED → autorisé (exception RG-06)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'ARCHIVED' }, error: null }, { count: 0, error: null }],
    });
    useSupabase(client);

    expect('token' in (await preparePhotoUpload(CARD, 'jpeg'))).toBe(true);
  });

  it('carte DECK → refus « journal gelé » (RG-03), aucune URL', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: { status: 'DECK' }, error: null }] });
    useSupabase(client);

    expect(await preparePhotoUpload(CARD, 'webp')).toEqual({ error: JOURNAL_MESSAGES.frozen });
    expect(client._bucket.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it('carte introuvable (autre utilisateur, RLS) → « Carte introuvable. »', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: null }] }));
    expect(await preparePhotoUpload(CARD, 'webp')).toEqual({ error: JOURNAL_MESSAGES.notFound });
  });

  it('12 photos déjà → quota, aucune URL', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'HAND' }, error: null }, { count: 12, error: null }],
    });
    useSupabase(client);

    expect(await preparePhotoUpload(CARD, 'webp')).toEqual({ error: JOURNAL_MESSAGES.quota });
    expect(client._bucket.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it('format inconnu → refus avant toute requête', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);

    expect(await preparePhotoUpload(CARD, 'gif' as never)).toEqual({ error: JOURNAL_MESSAGES.invalid });
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe('addPhoto', () => {
  it('insère la ligne sur le chemin recalculé côté serveur, réveille la carte, revalide', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { status: 'HAND' }, error: null }, // garde
        { error: null }, // insert
        { error: null }, // touchCardActivity
      ],
    });
    useSupabase(client);

    expect(await addPhoto(CARD, PHOTO, 'webp', 1600, 1200)).toEqual({});
    expect(client._builder.insert).toHaveBeenCalledWith({
      id: PHOTO,
      card_id: CARD,
      user_id: 'user-1',
      storage_path: `user-1/card-1/${PHOTO}.webp`,
      width: 1600,
      height: 1200,
    });
    expect(client._builder.update).toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
    expect(revalidatePath).toHaveBeenCalledWith('/pantheon');
  });

  it('quota dépassé par le trigger → objet envoyé supprimé, message quota', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { status: 'HAND' }, error: null },
        { error: { message: 'card_photos_quota_exceeded' } },
      ],
    });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await addPhoto(CARD, PHOTO, 'webp', 10, 10)).toEqual({ error: JOURNAL_MESSAGES.quota });
    expect(client._bucket.remove).toHaveBeenCalledWith([`user-1/card-1/${PHOTO}.webp`]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('autre erreur d’insert → objet supprimé, erreur DB', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'ARCHIVED' }, error: null }, { error: { message: 'x' } }],
    });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await addPhoto(CARD, PHOTO, 'jpeg', 10, 10)).toEqual({ error: JOURNAL_MESSAGES.db });
    expect(client._bucket.remove).toHaveBeenCalledWith([`user-1/card-1/${PHOTO}.jpg`]);
  });

  it('carte passée en Réserve entre-temps → refus, objet supprimé', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: { status: 'DECK' }, error: null }] });
    useSupabase(client);

    expect(await addPhoto(CARD, PHOTO, 'webp', 10, 10)).toEqual({ error: JOURNAL_MESSAGES.frozen });
    expect(client._bucket.remove).toHaveBeenCalledWith([`user-1/card-1/${PHOTO}.webp`]);
    expect(client._builder.insert).not.toHaveBeenCalled();
  });

  it('id non UUID ou dimensions hors bornes → refus sans requête', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);

    expect(await addPhoto(CARD, '../autre/x', 'webp', 10, 10)).toEqual({ error: JOURNAL_MESSAGES.invalid });
    expect(await addPhoto(CARD, PHOTO, 'webp', 0, 10)).toEqual({ error: JOURNAL_MESSAGES.invalid });
    expect(await addPhoto(CARD, PHOTO, 'webp', 1601, 10)).toEqual({ error: JOURNAL_MESSAGES.invalid });
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe('updatePhotoCaption', () => {
  it('légende rognée enregistrée, pas de revalidation', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'ARCHIVED' }, error: null }, { error: null, count: 1 }],
    });
    useSupabase(client);

    expect(await updatePhotoCaption(PHOTO, CARD, '  Mur porteur ')).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ caption: 'Mur porteur' }, { count: 'exact' });
    expect(client._builder.eq).toHaveBeenCalledWith('card_id', CARD);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('légende vide → null', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'HAND' }, error: null }, { error: null, count: 1 }],
    });
    useSupabase(client);

    await updatePhotoCaption(PHOTO, CARD, '   ');
    expect(client._builder.update).toHaveBeenCalledWith({ caption: null }, { count: 'exact' });
  });

  it('281 caractères → refus sans requête', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);

    expect(await updatePhotoCaption(PHOTO, CARD, 'a'.repeat(281))).toEqual({ error: JOURNAL_MESSAGES.captionTooLong });
    expect(client.from).not.toHaveBeenCalled();
  });

  it('photo d’une autre carte (count 0) → « Photo introuvable. »', async () => {
    useSupabase(makeSupabase({
      user: USER,
      responses: [{ data: { status: 'HAND' }, error: null }, { error: null, count: 0 }],
    }));
    expect(await updatePhotoCaption(PHOTO, CARD, 'x')).toEqual({ error: JOURNAL_MESSAGES.photoNotFound });
  });

  it('carte DECK → journal gelé', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { status: 'DECK' }, error: null }] }));
    expect(await updatePhotoCaption(PHOTO, CARD, 'x')).toEqual({ error: JOURNAL_MESSAGES.frozen });
  });
});

describe('deletePhoto', () => {
  it('objet supprimé puis ligne, revalide', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { status: 'HAND' }, error: null }, // garde
        { data: { storage_path: 'user-1/card-1/p1.webp' }, error: null }, // lecture de la photo
        { error: null, count: 1 }, // delete
      ],
    });
    useSupabase(client);

    expect(await deletePhoto(PHOTO, CARD)).toEqual({});
    expect(client._bucket.remove).toHaveBeenCalledWith(['user-1/card-1/p1.webp']);
    expect(client._builder.delete).toHaveBeenCalledWith({ count: 'exact' });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('échec Storage → ligne conservée, erreur de stockage', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { status: 'ARCHIVED' }, error: null },
        { data: { storage_path: 'user-1/card-1/p1.webp' }, error: null },
      ],
      storage: { remove: [{ data: null, error: { message: 'storage down' } }] },
    });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await deletePhoto(PHOTO, CARD)).toEqual({ error: JOURNAL_MESSAGES.storage });
    expect(client._builder.delete).not.toHaveBeenCalled();
  });

  it('photo absente de cette carte → « Photo introuvable. »', async () => {
    useSupabase(makeSupabase({
      user: USER,
      responses: [{ data: { status: 'HAND' }, error: null }, { data: null, error: null }],
    }));
    expect(await deletePhoto(PHOTO, CARD)).toEqual({ error: JOURNAL_MESSAGES.photoNotFound });
  });

  it('carte DECK → journal gelé, rien supprimé', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: { status: 'DECK' }, error: null }] });
    useSupabase(client);

    expect(await deletePhoto(PHOTO, CARD)).toEqual({ error: JOURNAL_MESSAGES.frozen });
    expect(client._bucket.remove).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 4: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run lib/journal-actions.test.ts`
Expected: FAIL, `Failed to resolve import "./journal-actions"`.

- [ ] **Step 5: Implémenter `lib/journal-storage.ts`**

```ts
// lib/journal-storage.ts
// Module ORDINAIRE, jamais 'use server' (toute fonction exportée d'un module
// 'use server' devient un endpoint public, voir lib/quest-guards.ts) : garde
// de statut et accès Storage du journal photo (RG-23, ADR-10), partagés par
// lib/journal-actions.ts et deleteCard (lib/actions.ts).

import type { ServerSupabase } from '@/lib/quest-guards';
import { JOURNAL_BUCKET, JOURNAL_MESSAGES, SIGNED_URL_TTL_S, cardFolder } from '@/lib/journal';
import type { CardStatus, JournalPhoto } from '@/types';

export type PhotoRow = Omit<JournalPhoto, 'url'> & { storage_path: string };
export const PHOTO_COLUMNS = 'id, card_id, storage_path, caption, width, height, created_at';

/** RG-23 : écriture autorisée en HAND et ARCHIVED, jamais en DECK (RG-03). Statut relu en base. */
export async function guardJournalCard(supabase: ServerSupabase, cardId: string): Promise<{ error?: string }> {
  const { data, error } = await supabase.from('cards').select('status').eq('id', cardId).maybeSingle();
  if (error) {
    console.error('[guardJournalCard]', error);
    return { error: JOURNAL_MESSAGES.db };
  }
  if (!data) return { error: JOURNAL_MESSAGES.notFound };
  if ((data as { status: CardStatus }).status === 'DECK') return { error: JOURNAL_MESSAGES.frozen };
  return {};
}

/** URL signées de lecture. Une ligne dont l'objet manque est écartée (loggée), jamais affichée cassée. */
export async function signPhotos(
  supabase: ServerSupabase,
  rows: PhotoRow[]
): Promise<{ photos: JournalPhoto[] } | { error: string }> {
  if (rows.length === 0) return { photos: [] };
  const { data, error } = await supabase.storage
    .from(JOURNAL_BUCKET)
    .createSignedUrls(rows.map(r => r.storage_path), SIGNED_URL_TTL_S);
  if (error || !data) {
    console.error('[signPhotos]', error);
    return { error: JOURNAL_MESSAGES.storage };
  }
  const urlByPath = new Map<string, string>();
  for (const entry of data) {
    if (entry.path && entry.signedUrl && !entry.error) urlByPath.set(entry.path, entry.signedUrl);
  }
  const photos: JournalPhoto[] = [];
  for (const { storage_path, ...photo } of rows) {
    const url = urlByPath.get(storage_path);
    if (!url) {
      console.error('[signPhotos] missing object', storage_path);
      continue;
    }
    photos.push({ ...photo, url });
  }
  return { photos };
}

/**
 * ADR-10 : purge explicite du dossier de la carte avant la suppression de sa
 * ligne (une cascade SQL ne supprime pas les objets). Liste le DOSSIER, pas
 * les lignes : efface aussi l'objet orphelin d'un envoi interrompu.
 */
export async function purgeCardPhotos(
  supabase: ServerSupabase,
  userId: string,
  cardId: string
): Promise<{ error?: string }> {
  const folder = cardFolder(userId, cardId);
  const bucket = supabase.storage.from(JOURNAL_BUCKET);
  const { data, error } = await bucket.list(folder, { limit: 1000 });
  if (error) {
    console.error('[purgeCardPhotos] list', error);
    return { error: JOURNAL_MESSAGES.purge };
  }
  const paths = (data ?? []).map(object => `${folder}/${object.name}`);
  if (paths.length === 0) return {};
  const { error: removeError } = await bucket.remove(paths);
  if (removeError) {
    console.error('[purgeCardPhotos] remove', removeError);
    return { error: JOURNAL_MESSAGES.purge };
  }
  return {};
}
```

- [ ] **Step 6: Implémenter `lib/journal-actions.ts`**

```ts
// lib/journal-actions.ts
// Server Actions du journal photo (RG-23, issue #161, ADR-10). Envoi en deux
// temps : preparePhotoUpload émet une URL d'envoi signée (aucune ligne), le
// navigateur envoie le fichier à Storage, addPhoto insère la ligne — le
// trigger SQL card_photos_quota garantit les 12 photos même en concurrence.
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { getUserOrError } from '@/lib/auth-user';
import { touchCardActivity } from '@/lib/quest-guards';
import {
  JOURNAL_BUCKET, JOURNAL_MESSAGES, MAX_PHOTOS, MAX_PHOTO_EDGE, PHOTO_FORMATS,
  normalizeCaption, photoPath, type PhotoFormat,
} from '@/lib/journal';
import { guardJournalCard, signPhotos, PHOTO_COLUMNS, type PhotoRow } from '@/lib/journal-storage';
import type { JournalPhoto } from '@/types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isDimension(value: number): boolean {
  return Number.isInteger(value) && value > 0 && value <= MAX_PHOTO_EDGE;
}

export async function listCardPhotos(cardId: string): Promise<{ photos: JournalPhoto[] } | { error: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  // Lecture non gardée par statut : lire n'est pas une interaction (RG-03).
  const { data, error } = await supabase
    .from('card_photos')
    .select(PHOTO_COLUMNS)
    .eq('card_id', cardId)
    .order('created_at', { ascending: true });
  if (error) {
    console.error('[listCardPhotos]', error);
    return { error: JOURNAL_MESSAGES.db };
  }
  return signPhotos(supabase, (data ?? []) as PhotoRow[]);
}

export async function preparePhotoUpload(
  cardId: string,
  format: PhotoFormat
): Promise<{ photoId: string; path: string; token: string } | { error: string }> {
  if (!PHOTO_FORMATS.includes(format)) return { error: JOURNAL_MESSAGES.invalid };
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardJournalCard(supabase, cardId);
  if (guard.error) return { error: guard.error };

  // Pré-contrôle : évite un envoi inutile. La garantie reste le trigger SQL.
  const { count, error: countError } = await supabase
    .from('card_photos')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId);
  if (countError) {
    console.error('[preparePhotoUpload] count', countError);
    return { error: JOURNAL_MESSAGES.db };
  }
  if ((count ?? 0) >= MAX_PHOTOS) return { error: JOURNAL_MESSAGES.quota };

  const photoId = crypto.randomUUID();
  const path = photoPath(auth.userId, cardId, photoId, format);
  const { data, error } = await supabase.storage.from(JOURNAL_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error('[preparePhotoUpload] sign', error);
    return { error: JOURNAL_MESSAGES.storage };
  }
  return { photoId, path, token: data.token };
}

export async function addPhoto(
  cardId: string,
  photoId: string,
  format: PhotoFormat,
  width: number,
  height: number
): Promise<{ error?: string }> {
  if (!UUID_RE.test(photoId) || !PHOTO_FORMATS.includes(format) || !isDimension(width) || !isDimension(height)) {
    return { error: JOURNAL_MESSAGES.invalid };
  }
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  // Chemin recalculé ici, jamais reçu du client.
  const path = photoPath(auth.userId, cardId, photoId, format);
  const discardUpload = async () => {
    const { error } = await supabase.storage.from(JOURNAL_BUCKET).remove([path]);
    if (error) console.error('[addPhoto] discard upload', path, error);
  };

  const guard = await guardJournalCard(supabase, cardId);
  if (guard.error) {
    await discardUpload();
    return { error: guard.error };
  }

  const { error } = await supabase
    .from('card_photos')
    .insert({ id: photoId, card_id: cardId, user_id: auth.userId, storage_path: path, width, height });
  if (error) {
    console.error('[addPhoto] insert', error);
    await discardUpload();
    const quota = typeof error.message === 'string' && error.message.includes('card_photos_quota_exceeded');
    return { error: quota ? JOURNAL_MESSAGES.quota : JOURNAL_MESSAGES.db };
  }

  // RG-22 : un ajout de photo est une activité. Best-effort.
  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  revalidatePath('/pantheon');
  return {};
}

export async function updatePhotoCaption(photoId: string, cardId: string, caption: string): Promise<{ error?: string }> {
  const normalized = normalizeCaption(caption);
  if ('error' in normalized) return { error: normalized.error };
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardJournalCard(supabase, cardId);
  if (guard.error) return { error: guard.error };

  const { error, count } = await supabase
    .from('card_photos')
    .update({ caption: normalized.caption }, { count: 'exact' })
    .eq('id', photoId)
    .eq('card_id', cardId);
  if (error) {
    console.error('[updatePhotoCaption]', error);
    return { error: JOURNAL_MESSAGES.db };
  }
  if (!count) return { error: JOURNAL_MESSAGES.photoNotFound };
  return {};
}

export async function deletePhoto(photoId: string, cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardJournalCard(supabase, cardId);
  if (guard.error) return { error: guard.error };

  const { data, error: readError } = await supabase
    .from('card_photos')
    .select('storage_path')
    .eq('id', photoId)
    .eq('card_id', cardId)
    .maybeSingle();
  if (readError) {
    console.error('[deletePhoto] read', readError);
    return { error: JOURNAL_MESSAGES.db };
  }
  if (!data) return { error: JOURNAL_MESSAGES.photoNotFound };

  // Objet d'abord : en cas d'échec, la ligne reste et la photo reste visible.
  const { error: removeError } = await supabase.storage
    .from(JOURNAL_BUCKET)
    .remove([(data as { storage_path: string }).storage_path]);
  if (removeError) {
    console.error('[deletePhoto] storage', removeError);
    return { error: JOURNAL_MESSAGES.storage };
  }

  const { error, count } = await supabase
    .from('card_photos')
    .delete({ count: 'exact' })
    .eq('id', photoId)
    .eq('card_id', cardId);
  if (error) {
    console.error('[deletePhoto] delete', error);
    return { error: JOURNAL_MESSAGES.db };
  }
  if (!count) return { error: JOURNAL_MESSAGES.photoNotFound };

  revalidatePath('/exposition');
  revalidatePath('/pantheon');
  return {};
}
```

- [ ] **Step 7: Lancer les tests et le typage**

Run: `npx vitest run lib/journal-actions.test.ts lib/auth-user.test.ts && npx tsc --noEmit`
Expected: PASS, aucune erreur de type. Si `crypto.randomUUID` n'est pas espionnable (`vi.spyOn` lève), utiliser `vi.stubGlobal('crypto', { ...crypto, randomUUID: () => PHOTO })` dans ce test.

- [ ] **Step 8: Commit**

```bash
git add lib/__tests__/supabase-mock.ts lib/auth-user.ts lib/auth-user.test.ts lib/journal-storage.ts lib/journal-actions.ts lib/journal-actions.test.ts
git commit -m "feat: photo journal server actions with signed uploads (RG-23)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: `deleteCard` purge le journal avant la ligne `cards`

**Files:**
- Modify: `lib/actions.ts` (`deleteCard`, imports)
- Modify: `lib/actions.test.ts:456-514` (`describe('deleteCard …')`)

**Interfaces:**
- Consumes: `purgeCardPhotos(supabase, userId, cardId)` (Task 3), `getUserOrError` avec `userId` (Task 3).

- [ ] **Step 1: Réécrire les tests de `deleteCard`**

Remplacer le bloc `describe('deleteCard — RG-06 …')` de `lib/actions.test.ts` par :

```ts
describe('deleteCard — RG-06 (suppression depuis Réserve ou Panthéon) + purge du journal (RG-23)', () => {
  it('I-11 : carte DECK → purge du dossier journal, puis suppression, revalide /reserve et /pantheon', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'DECK' }, error: null }, { error: null, count: 1 }],
      storage: { list: [{ data: [{ name: 'p1.webp' }, { name: 'p2.jpg' }], error: null }] },
    });
    useSupabase(client);

    const res = await deleteCard('card-1');

    expect(res).toEqual({});
    expect(client._bucket.list).toHaveBeenCalledWith('user-1/card-1', { limit: 1000 });
    expect(client._bucket.remove).toHaveBeenCalledWith(['user-1/card-1/p1.webp', 'user-1/card-1/p2.jpg']);
    expect(client._builder.delete).toHaveBeenCalledWith({ count: 'exact' });
    expect(client._builder.in).toHaveBeenCalledWith('status', ['DECK', 'ARCHIVED']);
    expect(revalidatePath).toHaveBeenCalledWith('/reserve');
    expect(revalidatePath).toHaveBeenCalledWith('/pantheon');
  });

  it('I-11b : carte ARCHIVED sans photo → aucun remove, suppression', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'ARCHIVED' }, error: null }, { error: null, count: 1 }],
    });
    useSupabase(client);

    expect(await deleteCard('card-2')).toEqual({});
    expect(client._bucket.remove).not.toHaveBeenCalled();
    expect(client._builder.delete).toHaveBeenCalledWith({ count: 'exact' });
  });

  it('I-12a : carte HAND → refus AVANT toute purge (le journal reste intact)', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: { status: 'HAND' }, error: null }] });
    useSupabase(client);

    expect((await deleteCard('card-1')).error).toBe('Carte introuvable ou non supprimable.');
    expect(client._bucket.list).not.toHaveBeenCalled();
    expect(client._builder.delete).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('I-12a bis : carte inexistante → message non supprimable', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: null }] }));
    expect((await deleteCard('card-1')).error).toBe('Carte introuvable ou non supprimable.');
  });

  it('I-12b : delete count 0 (statut changé entre-temps) → message non supprimable', async () => {
    useSupabase(makeSupabase({
      user: USER,
      responses: [{ data: { status: 'DECK' }, error: null }, { error: null, count: 0 }],
    }));
    expect((await deleteCard('card-1')).error).toBe('Carte introuvable ou non supprimable.');
  });

  it('I-12c : erreur DB à la lecture → « Erreur base de données »', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: { message: 'x' } }] }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await deleteCard('card-1')).error).toBe('Erreur base de données');
  });

  it('I-12d : échec de purge → suppression annulée avec erreur (ADR-10, aucun orphelin)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'ARCHIVED' }, error: null }],
      storage: {
        list: [{ data: [{ name: 'p1.webp' }], error: null }],
        remove: [{ data: null, error: { message: 'storage down' } }],
      },
    });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await deleteCard('card-1')).toEqual({ error: 'Impossible de supprimer les photos du journal — réessaie.' });
    expect(client._builder.delete).not.toHaveBeenCalled();
  });

  it('I-13d : sans session → « Non authentifié »', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);
    expect(await deleteCard('card-1')).toEqual({ error: 'Non authentifié' });
    expect(client.from).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run lib/actions.test.ts -t deleteCard`
Expected: FAIL (I-11 : `list` jamais appelé ; I-12a : `delete` appelé).

- [ ] **Step 3: Implémenter**

Dans `lib/actions.ts`, ajouter aux imports :

```ts
import { purgeCardPhotos } from '@/lib/journal-storage';
import type { CardRarity, CardStatus, CardType } from '@/types';
```

(remplace la ligne `import type { CardRarity, CardType } from '@/types';`). Puis remplacer `deleteCard` :

```ts
export async function deleteCard(cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  // RG-23 / ADR-10 : les photos du journal partent AVANT la ligne (une cascade
  // SQL ne supprime pas les objets Storage). Statut vérifié avant la purge :
  // un appel sur une carte en Exposition ne doit jamais vider son journal.
  const { data: cardRow, error: readError } = await supabase
    .from('cards')
    .select('status')
    .eq('id', cardId)
    .maybeSingle();
  if (readError) {
    console.error('[deleteCard] read', readError);
    return { error: 'Erreur base de données' };
  }
  const status = (cardRow as { status: CardStatus } | null)?.status;
  if (status !== 'DECK' && status !== 'ARCHIVED') {
    return { error: 'Carte introuvable ou non supprimable.' };
  }

  const purge = await purgeCardPhotos(supabase, auth.userId, cardId);
  if (purge.error) return { error: purge.error };

  const { error, count } = await supabase
    .from('cards')
    .delete({ count: 'exact' })
    .eq('id', cardId)
    .in('status', ['DECK', 'ARCHIVED']); // RG-06 : suppression Réserve + Panthéon, jamais en Exposition

  if (error) {
    console.error('[deleteCard]', error);
    return { error: 'Erreur base de données' };
  }
  if (count === null || count === 0) {
    return { error: 'Carte introuvable ou non supprimable.' };
  }

  revalidatePath('/reserve');
  revalidatePath('/pantheon');
  return {};
}
```

- [ ] **Step 4: Lancer les tests**

Run: `npx vitest run lib/actions.test.ts`
Expected: PASS (tout le fichier, y compris le test de surface).

- [ ] **Step 5: Commit**

```bash
git add lib/actions.ts lib/actions.test.ts
git commit -m "feat: deleting a card purges its photo journal first (ADR-10)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Réserve — compte de photos et confirmation de suppression

**Files:**
- Modify: `app/reserve/page.tsx`
- Modify: `app/reserve/page.test.tsx`
- Modify: `components/card/ReserveClient.tsx`
- Modify: `components/card/ReserveClient.test.tsx`

**Interfaces:**
- Consumes: `countPhotosByCard`, `deleteCardDescription` (Task 2).
- Produces: prop `photoCountById?: Record<string, number>` (défaut `{}`) sur `ReserveClient`. Le même patron est appliqué à l'Exposition et au Panthéon en Task 9, avec l'inspecteur qui le consomme.

- [ ] **Step 1: Tests de la page Réserve et de la confirmation**

Dans `app/reserve/page.test.tsx`, ajouter dans le `describe` :

```ts
  it('erreur sur le compte de photos → lève', async () => {
    useResponses([
      { data: [CARD], error: null },
      { count: 1, error: null },
      { data: [], error: null },
      { data: null, error: { message: 'photos boom' } },
    ]);

    await expect(ReservePage()).rejects.toThrow('photos boom');
  });

  it('compte les photos par carte pour la confirmation de suppression', async () => {
    useResponses([
      { data: [CARD], error: null },
      { count: 1, error: null },
      { data: [], error: null },
      { data: [{ card_id: 'c1' }, { card_id: 'c1' }], error: null },
    ]);

    const element = await ReservePage();

    expect(element.props.photoCountById).toEqual({ c1: 2 });
  });
```

et mettre à jour l'attente du test « Réserve réellement vide » :

```ts
    expect(element.props).toEqual({ initialCards: [], expositionFull: false, photoCountById: {} });
```

Dans `components/card/ReserveClient.test.tsx` (fixtures `makeCard` et `renderWithToast` déjà présentes), ajouter `fireEvent` à l'import de `@testing-library/react`, puis dans le `describe('ReserveClient')` :

```tsx
  it('RG-23 : la confirmation de suppression annonce les photos du journal', () => {
    renderWithToast(
      <ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} photoCountById={{ c1: 3 }} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer Alpha' }));

    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'La carte et sa progression seront perdues, ainsi que ses 3 photos du journal.'
    );
  });

  it('RG-23 : carte sans photo → texte d’origine', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer Alpha' }));

    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'Cette action est définitive. La carte et sa progression seront perdues.'
    );
  });
```

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run app/reserve/page.test.tsx components/card/ReserveClient.test.tsx`
Expected: FAIL (prop `photoCountById` absente, texte d'origine).

- [ ] **Step 3: Page Réserve**

`app/reserve/page.tsx` — après le calcul de `questMap` (avant `const cards`), ajouter :

```ts
  // RG-23 : nombre de photos du journal, annoncé dans la confirmation de suppression.
  const { data: photos, error: photosError } = await supabase
    .from('card_photos')
    .select('card_id')
    .in('card_id', cardIds);
  if (photosError) throw new Error(photosError.message);
```

changer le type et les retours :

```ts
async function getReserveData(): Promise<{ cards: CardWithProgress[]; expositionCount: number; photoCountById: Record<string, number> }> {
```

```ts
  if (!reserveCards?.length) return { cards: [], expositionCount: expositionCount ?? 0, photoCountById: {} };
```

```ts
  return { cards, expositionCount: expositionCount ?? 0, photoCountById: countPhotosByCard(photos ?? []) };
```

```tsx
export default async function ReservePage() {
  const { cards, expositionCount, photoCountById } = await getReserveData();
  return <ReserveClient initialCards={cards} expositionFull={expositionCount >= MAX_HAND} photoCountById={photoCountById} />;
}
```

avec `import { countPhotosByCard } from '@/lib/journal';`.

- [ ] **Step 4: Client Réserve**

`ReserveClient.tsx` : ajouter la prop `photoCountById?: Record<string, number>` (défaut `{}` dans le destructuring), et dans le `ConfirmDialog` :

```tsx
        description={deleteCardDescription(photoCountById[confirmingCard.id] ?? 0)}
```

avec `import { deleteCardDescription } from '@/lib/journal';`.

- [ ] **Step 5: Lancer les tests et le typage**

Run: `npx vitest run app/reserve components/card/ReserveClient.test.tsx && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/reserve/page.tsx app/reserve/page.test.tsx components/card/ReserveClient.tsx components/card/ReserveClient.test.tsx
git commit -m "feat: journal photo count in reserve delete confirmation (RG-23)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Compression navigateur et orchestration d'un envoi

**Files:**
- Create: `lib/photo-compress.ts`
- Create: `lib/journal-upload.ts`
- Create: `lib/journal-upload.test.ts`

**Interfaces:**
- Consumes: `fitWithin`, `UnsupportedImageError`, `type PhotoFormat` (Task 2) ; signatures de `preparePhotoUpload` / `addPhoto` (Task 3).
- Produces (`lib/photo-compress.ts`) : `type CompressedPhoto = { blob: Blob; format: PhotoFormat; width: number; height: number }`, `compressPhoto(file: File): Promise<CompressedPhoto>` (lève `UnsupportedImageError` si l'image ne se décode pas).
- Produces (`lib/journal-upload.ts`) : `type UploadStep = 'compressing' | 'uploading' | 'saving'`, `type UploadOutcome = { status: 'done' } | { status: 'unsupported' } | { status: 'failed'; error: string }`, `type UploadDeps`, `uploadPhoto(cardId: string, file: File, deps: UploadDeps, onStep?: (step: UploadStep) => void): Promise<UploadOutcome>`.

`compressPhoto` dépend de `createImageBitmap` et du canvas, absents de jsdom : elle est couverte par l'e2e (Task 10, vraie image 2400×1200 → ligne 1600×800 en base). L'orchestration est testée ici avec des dépendances injectées.

- [ ] **Step 1: Écrire les tests d'orchestration**

Créer `lib/journal-upload.test.ts` :

```ts
// lib/journal-upload.test.ts
// Orchestration d'un envoi de photo (RG-23) : compression → URL signée →
// envoi Storage → ligne en base. Dépendances injectées.
import { describe, it, expect, vi } from 'vitest';
import { uploadPhoto, type UploadDeps } from './journal-upload';
import { UnsupportedImageError } from './journal';

const FILE = new File([new Uint8Array([1])], 'photo.jpg', { type: 'image/jpeg' });
const COMPRESSED = { blob: new Blob([new Uint8Array([2])], { type: 'image/webp' }), format: 'webp' as const, width: 1600, height: 1200 };

function deps(overrides: Partial<UploadDeps> = {}): UploadDeps {
  return {
    compress: vi.fn(async () => COMPRESSED),
    prepare: vi.fn(async () => ({ photoId: 'p1', path: 'u/c/p1.webp', token: 'tok' })),
    upload: vi.fn(async () => ({})),
    add: vi.fn(async () => ({})),
    ...overrides,
  };
}

describe('uploadPhoto', () => {
  it('chemin nominal : étapes dans l’ordre, ligne ajoutée avec format et dimensions compressées', async () => {
    const d = deps();
    const steps: string[] = [];

    const outcome = await uploadPhoto('c', FILE, d, s => steps.push(s));

    expect(outcome).toEqual({ status: 'done' });
    expect(steps).toEqual(['compressing', 'uploading', 'saving']);
    expect(d.prepare).toHaveBeenCalledWith('c', 'webp');
    expect(d.upload).toHaveBeenCalledWith('u/c/p1.webp', 'tok', COMPRESSED.blob);
    expect(d.add).toHaveBeenCalledWith('c', 'p1', 'webp', 1600, 1200);
  });

  it('image indécodable → « unsupported », rien n’est envoyé', async () => {
    const d = deps({ compress: vi.fn(async () => { throw new UnsupportedImageError('x.heic'); }) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'unsupported' });
    expect(d.prepare).not.toHaveBeenCalled();
  });

  it('autre échec de compression → « failed »', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const d = deps({ compress: vi.fn(async () => { throw new Error('canvas'); }) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'failed', error: 'compression' });
    errorSpy.mockRestore();
  });

  it('refus serveur à la préparation (quota, gelé) → « failed » avec le message', async () => {
    const d = deps({ prepare: vi.fn(async () => ({ error: '12 photos max atteint.' })) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'failed', error: '12 photos max atteint.' });
    expect(d.upload).not.toHaveBeenCalled();
  });

  it('échec de l’envoi Storage → « failed », aucune ligne', async () => {
    const d = deps({ upload: vi.fn(async () => ({ error: 'network' })) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'failed', error: 'network' });
    expect(d.add).not.toHaveBeenCalled();
  });

  it('échec de l’insert → « failed »', async () => {
    const d = deps({ add: vi.fn(async () => ({ error: 'Erreur base de données' })) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'failed', error: 'Erreur base de données' });
  });

  it('Server Action rejetée (réseau, timeout) → « failed », jamais une exception', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const d = deps({ prepare: vi.fn(async () => { throw new Error('fetch failed'); }) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'failed', error: 'network' });
    errorSpy.mockRestore();
  });
});
```

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run lib/journal-upload.test.ts`
Expected: FAIL, `Failed to resolve import "./journal-upload"`.

- [ ] **Step 3: Implémenter `lib/journal-upload.ts`**

```ts
// lib/journal-upload.ts
// Envoi d'une photo du journal (RG-23) : compression → URL d'envoi signée →
// envoi direct à Storage → ligne en base. Dépendances injectées : le
// composant fournit les vraies (canvas, Server Actions, client Supabase),
// les tests des doublures. Ne lève jamais : renvoie un UploadOutcome.

import { UnsupportedImageError, type PhotoFormat } from '@/lib/journal';
import type { CompressedPhoto } from '@/lib/photo-compress';

export type UploadStep = 'compressing' | 'uploading' | 'saving';
export type UploadOutcome = { status: 'done' } | { status: 'unsupported' } | { status: 'failed'; error: string };

export type UploadDeps = {
  compress: (file: File) => Promise<CompressedPhoto>;
  prepare: (cardId: string, format: PhotoFormat) => Promise<{ photoId: string; path: string; token: string } | { error: string }>;
  upload: (path: string, token: string, blob: Blob) => Promise<{ error?: string }>;
  add: (cardId: string, photoId: string, format: PhotoFormat, width: number, height: number) => Promise<{ error?: string }>;
};

export async function uploadPhoto(
  cardId: string,
  file: File,
  deps: UploadDeps,
  onStep?: (step: UploadStep) => void
): Promise<UploadOutcome> {
  onStep?.('compressing');
  let compressed: CompressedPhoto;
  try {
    compressed = await deps.compress(file);
  } catch (error) {
    if (error instanceof UnsupportedImageError) return { status: 'unsupported' };
    console.error('[uploadPhoto] compress', error);
    return { status: 'failed', error: 'compression' };
  }

  try {
    onStep?.('uploading');
    const ticket = await deps.prepare(cardId, compressed.format);
    if ('error' in ticket) return { status: 'failed', error: ticket.error };
    const sent = await deps.upload(ticket.path, ticket.token, compressed.blob);
    if (sent.error) return { status: 'failed', error: sent.error };

    onStep?.('saving');
    const added = await deps.add(cardId, ticket.photoId, compressed.format, compressed.width, compressed.height);
    if (added.error) return { status: 'failed', error: added.error };
    return { status: 'done' };
  } catch (error) {
    // Server Action rejetée (réseau, timeout Vercel).
    console.error('[uploadPhoto]', error);
    return { status: 'failed', error: 'network' };
  }
}
```

- [ ] **Step 4: Implémenter `lib/photo-compress.ts`**

```ts
// lib/photo-compress.ts
// Compression côté navigateur (RG-23) : décodage natif, réduction à 1600 px
// sur le grand côté, encodage WebP — repli JPEG si le navigateur n'encode pas
// le WebP (canvas.toBlob renvoie alors un autre type, ex. anciens Safari).
// Navigateur uniquement : jsdom n'a ni createImageBitmap ni canvas, couvert
// par e2e/journal.spec.ts. Le canvas efface l'EXIF (d'où la date d'ajout).

import { fitWithin, UnsupportedImageError, type PhotoFormat } from '@/lib/journal';

export type CompressedPhoto = { blob: Blob; format: PhotoFormat; width: number; height: number };

const QUALITY = 0.82;

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, type, QUALITY));
}

export async function compressPhoto(file: File): Promise<CompressedPhoto> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (error) {
    console.error('[compressPhoto] decode failed', file.type, error);
    throw new UnsupportedImageError(file.name);
  }

  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas 2d context unavailable');
    context.drawImage(bitmap, 0, 0, width, height);

    const webp = await encode(canvas, 'image/webp');
    if (webp?.type === 'image/webp') return { blob: webp, format: 'webp', width, height };
    const jpeg = await encode(canvas, 'image/jpeg');
    if (!jpeg) throw new Error('canvas encoding failed');
    return { blob: jpeg, format: 'jpeg', width, height };
  } finally {
    bitmap.close();
  }
}
```

- [ ] **Step 5: Lancer les tests et le typage**

Run: `npx vitest run lib/journal-upload.test.ts && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/photo-compress.ts lib/journal-upload.ts lib/journal-upload.test.ts
git commit -m "feat: client-side photo compression and upload orchestration (RG-23)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Composant `CardJournal` (onglet Journal)

**Files:**
- Create: `components/card/CardJournal.tsx`
- Create: `components/card/CardJournal.test.tsx`

**Interfaces:**
- Consumes: `listCardPhotos`, `preparePhotoUpload`, `addPhoto` (Task 3) ; `uploadPhoto`, `UploadStep` (Task 6) ; `compressPhoto` (Task 6) ; `createClient` de `@/lib/supabase/client` ; helpers de Task 2. La visionneuse est ajoutée en Task 8.
- Produces: `CardJournal({ cardId: string; canEdit: boolean; onCountChange?: (count: number) => void })`.

- [ ] **Step 1: Écrire les tests**

Créer `components/card/CardJournal.test.tsx` :

```tsx
// @vitest-environment jsdom
// components/card/CardJournal.test.tsx
// Onglet Journal (RG-23, issue #161) : trois états, ajout multiple, quota,
// format illisible, échec + Réessayer.
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/journal-actions', () => ({
  listCardPhotos: vi.fn(),
  preparePhotoUpload: vi.fn(),
  addPhoto: vi.fn(),
  updatePhotoCaption: vi.fn(),
  deletePhoto: vi.fn(),
}));
vi.mock('@/lib/journal-upload', () => ({ uploadPhoto: vi.fn() }));
vi.mock('@/lib/photo-compress', () => ({ compressPhoto: vi.fn() }));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));

import { CardJournal } from './CardJournal';
import { listCardPhotos } from '@/lib/journal-actions';
import { uploadPhoto } from '@/lib/journal-upload';
import { ToastProvider } from '@/components/ui/ToastProvider';
import type { JournalPhoto } from '@/types';

function photo(i: number): JournalPhoto {
  return { id: `p${i}`, card_id: 'c1', caption: null, width: 10, height: 10, created_at: `2026-10-0${i}T00:00:00Z`, url: `https://s/p${i}` };
}

function files(n: number): File[] {
  return Array.from({ length: n }, (_, i) => new File([new Uint8Array([i])], `f${i}.jpg`, { type: 'image/jpeg' }));
}

function renderJournal(props: Partial<{ canEdit: boolean; onCountChange: (n: number) => void }> = {}) {
  return render(
    <ToastProvider>
      <CardJournal cardId="c1" canEdit={props.canEdit ?? true} onCountChange={props.onCountChange} />
    </ToastProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

describe('CardJournal — états', () => {
  it('loading puis vide : texte de la fiche + bouton d’ajout', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    renderJournal();

    expect(screen.getByRole('status')).toHaveTextContent('Chargement du journal…');
    expect(await screen.findByText("Aucune photo. Garde une trace de l'avancement.")).toBeInTheDocument();
    expect(screen.getByLabelText('Ajouter des photos')).toHaveAttribute('accept', 'image/*');
    expect(screen.getByLabelText('Ajouter des photos')).toHaveAttribute('multiple');
    expect(screen.getByLabelText('Ajouter des photos')).not.toHaveAttribute('capture');
  });

  it('erreur → alerte + Réessayer qui recharge', async () => {
    (listCardPhotos as Mock)
      .mockResolvedValueOnce({ error: 'Erreur base de données' })
      .mockResolvedValueOnce({ photos: [photo(1)] });
    renderJournal();

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('button', { name: 'Ouvrir la photo 1' })).toBeInTheDocument();
  });

  it('Server Action rejetée → message réseau, jamais un journal vide', async () => {
    (listCardPhotos as Mock).mockRejectedValue(new Error('fetch failed'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderJournal();

    expect(await screen.findByRole('alert')).toHaveTextContent('Journal indisponible — réessaie.');
    expect(screen.queryByText("Aucune photo. Garde une trace de l'avancement.")).not.toBeInTheDocument();
  });

  it('grille chronologique + compte remonté au parent', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1), photo(2)] });
    const onCountChange = vi.fn();
    renderJournal({ onCountChange });

    const buttons = await screen.findAllByRole('button', { name: /Ouvrir la photo/ });
    expect(buttons.map(b => b.getAttribute('aria-label'))).toEqual(['Ouvrir la photo 1', 'Ouvrir la photo 2']);
    expect(onCountChange).toHaveBeenLastCalledWith(2);
  });

  it('lecture seule (canEdit=false) → pas de bouton d’ajout', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    renderJournal({ canEdit: false });

    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");
    expect(screen.queryByLabelText('Ajouter des photos')).not.toBeInTheDocument();
  });
});

describe('CardJournal — ajout', () => {
  it('quota : 10 en place, 5 choisies → 2 envoyées, toast « 12 photos max — 3 ignorées »', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: Array.from({ length: 10 }, (_, i) => photo(i + 1)) });
    (uploadPhoto as Mock).mockResolvedValue({ status: 'done' });
    renderJournal();
    await screen.findByRole('button', { name: 'Ouvrir la photo 10' });

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(5) } });

    expect(await screen.findByText('12 photos max — 3 ignorées')).toBeInTheDocument();
    await waitFor(() => expect(uploadPhoto).toHaveBeenCalledTimes(2));
  });

  it('format illisible retiré + toast ; la photo valide part et la grille se recharge', async () => {
    (listCardPhotos as Mock)
      .mockResolvedValueOnce({ photos: [] })
      .mockResolvedValueOnce({ photos: [photo(1)] });
    (uploadPhoto as Mock)
      .mockResolvedValueOnce({ status: 'unsupported' })
      .mockResolvedValueOnce({ status: 'done' });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(2) } });

    expect(await screen.findByText('Format non pris en charge — utilise JPEG, PNG ou WebP.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Ouvrir la photo 1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument();
    expect(listCardPhotos).toHaveBeenCalledTimes(2);
  });

  it('échec → vignette en erreur avec Réessayer, toast « 1 photo(s) non envoyée(s). »', async () => {
    (listCardPhotos as Mock).mockResolvedValueOnce({ photos: [] }).mockResolvedValue({ photos: [photo(1)] });
    (uploadPhoto as Mock)
      .mockResolvedValueOnce({ status: 'failed', error: 'network' })
      .mockResolvedValueOnce({ status: 'done' });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(1) } });

    expect(await screen.findByText('1 photo(s) non envoyée(s).')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer l’envoi' }));
    expect(await screen.findByRole('button', { name: 'Ouvrir la photo 1' })).toBeInTheDocument();
    expect(uploadPhoto).toHaveBeenCalledTimes(2);
  });

  it('pendant un envoi, la vignette affiche l’étape et l’ajout est désactivé', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    let finish: (v: { status: 'done' }) => void = () => {};
    (uploadPhoto as Mock).mockImplementation((_c: string, _f: File, _d: unknown, onStep: (s: string) => void) => {
      onStep('uploading');
      return new Promise(resolve => { finish = resolve; });
    });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(1) } });

    expect(await screen.findByText('Envoi…')).toBeInTheDocument();
    expect(screen.getByLabelText('Ajouter des photos')).toBeDisabled();
    finish({ status: 'done' });
  });
});
```

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run components/card/CardJournal.test.tsx`
Expected: FAIL, `Failed to resolve import "./CardJournal"`.

- [ ] **Step 3: Implémenter `components/card/CardJournal.tsx`**

```tsx
// components/card/CardJournal.tsx
// Onglet Journal de l'inspecteur (RG-23, issue #161) : grille chronologique
// de 3 colonnes, ajout multiple (compression → URL signée → Storage → ligne),
// une vignette d'étape par envoi, envois séquentiels. Chargé à l'ouverture de
// l'onglet (URL signées d'une heure, jamais mises en cache par le SW).
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { listCardPhotos, preparePhotoUpload, addPhoto } from '@/lib/journal-actions';
import { uploadPhoto, type UploadDeps, type UploadStep } from '@/lib/journal-upload';
import { compressPhoto } from '@/lib/photo-compress';
import { createClient } from '@/lib/supabase/client';
import {
  JOURNAL_BUCKET, JOURNAL_MESSAGES, MAX_PHOTOS, failedUploadsMessage, quotaIgnoredMessage, splitSelection,
} from '@/lib/journal';
import { useToast } from '@/components/ui/ToastProvider';
import type { JournalPhoto } from '@/types';

const UPLOAD_DEPS: UploadDeps = {
  compress: compressPhoto,
  prepare: preparePhotoUpload,
  add: addPhoto,
  upload: async (path, token, blob) => {
    const { error } = await createClient()
      .storage.from(JOURNAL_BUCKET)
      .uploadToSignedUrl(path, token, blob, { contentType: blob.type });
    if (error) {
      console.error('[CardJournal] storage upload', error);
      return { error: error.message };
    }
    return {};
  },
};

const STEP_LABELS: Record<UploadStep, string> = {
  compressing: 'Compression…',
  uploading: 'Envoi…',
  saving: 'Enregistrement…',
};

type Tile = { key: number; file: File; previewUrl: string; state: UploadStep | 'error' | 'done' };

interface CardJournalProps {
  cardId: string;
  /** HAND ou ARCHIVED (RG-23) ; jamais vrai pour une carte en Réserve. */
  canEdit: boolean;
  onCountChange?: (count: number) => void;
}

export function CardJournal({ cardId, canEdit, onCountChange }: CardJournalProps) {
  const { showToast } = useToast();
  const [photos, setPhotos] = useState<JournalPhoto[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [busy, setBusy] = useState(false);
  const nextKey = useRef(0);
  const lastItemRef = useRef<HTMLLIElement>(null);
  const scrolledRef = useRef(false);

  const load = useCallback(async (): Promise<boolean> => {
    try {
      const result = await listCardPhotos(cardId);
      if ('error' in result) {
        setLoadError(result.error);
        return false;
      }
      setLoadError(null);
      setPhotos(result.photos);
      return true;
    } catch (error) {
      console.error('[CardJournal] listCardPhotos failed', error);
      setLoadError(JOURNAL_MESSAGES.network);
      return false;
    }
  }, [cardId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (photos) onCountChange?.(photos.length);
  }, [photos, onCountChange]);

  // À l'ouverture, la grille défile jusqu'à la dernière photo (fiche, parcours 2).
  useEffect(() => {
    if (!photos?.length || scrolledRef.current) return;
    scrolledRef.current = true;
    lastItemRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [photos]);

  function setTileState(key: number, state: Tile['state']) {
    setTiles(current => current.map(t => (t.key === key ? { ...t, state } : t)));
  }

  function dropTiles(predicate: (t: Tile) => boolean) {
    setTiles(current => {
      for (const t of current) if (predicate(t)) URL.revokeObjectURL(t.previewUrl);
      return current.filter(t => !predicate(t));
    });
  }

  async function runUploads(batch: Tile[]) {
    setBusy(true);
    let failed = 0;
    let unsupported = 0;
    for (const tile of batch) {
      const outcome = await uploadPhoto(cardId, tile.file, UPLOAD_DEPS, step => setTileState(tile.key, step));
      if (outcome.status === 'done') setTileState(tile.key, 'done');
      else if (outcome.status === 'unsupported') {
        unsupported++;
        dropTiles(t => t.key === tile.key);
      } else {
        failed++;
        setTileState(tile.key, 'error');
      }
    }
    if (unsupported > 0) showToast(JOURNAL_MESSAGES.unsupportedFormat);
    if (failed > 0) showToast(failedUploadsMessage(failed));
    if (batch.length - unsupported - failed > 0) {
      // Les photos envoyées remplacent leur vignette locale une fois signées.
      if (await load()) dropTiles(t => t.state === 'done');
    }
    setBusy(false);
  }

  function handleFiles(list: FileList | null, input: HTMLInputElement) {
    const selected = Array.from(list ?? []);
    input.value = ''; // permet de re-sélectionner le même fichier
    if (selected.length === 0) return;
    const { accepted, ignored } = splitSelection(selected.length, (photos?.length ?? 0) + tiles.length);
    if (ignored > 0) showToast(quotaIgnoredMessage(ignored));
    const batch: Tile[] = selected.slice(0, accepted).map(file => ({
      key: nextKey.current++,
      file,
      previewUrl: URL.createObjectURL(file),
      state: 'compressing',
    }));
    if (batch.length === 0) return;
    setTiles(current => [...current, ...batch]);
    void runUploads(batch);
  }

  function handleRetry(tile: Tile) {
    setTileState(tile.key, 'compressing');
    void runUploads([{ ...tile, state: 'compressing' }]);
  }

  if (photos === null && loadError === null) {
    return <p role="status" className="text-sm text-muted">Chargement du journal…</p>;
  }

  if (photos === null) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">{loadError}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="flex min-h-11 items-center rounded-md border border-surface-raised px-3 text-xs text-muted transition-colors hover:text-ink"
        >
          Réessayer
        </button>
      </div>
    );
  }

  const full = photos.length + tiles.length >= MAX_PHOTOS;
  const empty = photos.length === 0 && tiles.length === 0;

  return (
    <div className="flex flex-col gap-3">
      {canEdit && (
        <label
          className={[
            'flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-white transition-opacity',
            busy || full ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:opacity-90',
          ].join(' ')}
        >
          Ajouter des photos
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={busy || full}
            aria-label="Ajouter des photos"
            className="sr-only"
            onChange={e => handleFiles(e.currentTarget.files, e.currentTarget)}
          />
        </label>
      )}

      {empty ? (
        <p className="text-sm text-muted">{JOURNAL_MESSAGES.empty}</p>
      ) : (
        <ul role="list" aria-label="Photos du journal" className="grid grid-cols-3 gap-2">
          {photos.map((p, i) => (
            <li key={p.id} ref={i === photos.length - 1 ? lastItemRef : undefined}>
              <button
                type="button"
                aria-label={`Ouvrir la photo ${i + 1}`}
                className="block w-full overflow-hidden rounded-md"
              >
                <img src={p.url} alt={p.caption ?? ''} loading="lazy" className="aspect-square w-full object-cover" />
              </button>
            </li>
          ))}
          {tiles.map(tile => (
            <li key={`tile-${tile.key}`} className="relative overflow-hidden rounded-md">
              <img src={tile.previewUrl} alt="" className="aspect-square w-full object-cover opacity-60" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-ink/40 p-1 text-center text-xs font-medium text-white">
                {tile.state === 'error' ? (
                  <>
                    <span>Échec</span>
                    <button
                      type="button"
                      aria-label="Réessayer l’envoi"
                      disabled={busy}
                      onClick={() => handleRetry(tile)}
                      className="min-h-11 rounded-md bg-white/90 px-2 text-ink disabled:opacity-50"
                    >
                      Réessayer
                    </button>
                  </>
                ) : tile.state === 'done' ? (
                  <span>Envoyée</span>
                ) : (
                  <span role="status">{STEP_LABELS[tile.state]}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

Le clic sur une vignette (ouverture de la visionneuse) est branché en Task 8.

- [ ] **Step 4: Lancer les tests**

Run: `npx vitest run components/card/CardJournal.test.tsx && npx tsc --noEmit && npm run lint`
Expected: PASS. `npm run lint` peut émettre `@next/next/no-img-element` en **warning** (comme `CardBase.tsx`) : les URL signées changent à chaque chargement et ne passent pas par `next/image`. Pas d'erreur.

- [ ] **Step 5: Commit**

```bash
git add components/card/CardJournal.tsx components/card/CardJournal.test.tsx
git commit -m "feat: journal tab with multi-photo upload and per-photo progress (RG-23)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Visionneuse plein écran `PhotoViewer`

**Files:**
- Create: `components/card/PhotoViewer.tsx`
- Create: `components/card/PhotoViewer.test.tsx`
- Modify: `components/card/CardJournal.tsx` (rendu de la visionneuse)
- Modify: `app/globals.css` (token `--z-viewer`)

**Interfaces:**
- Consumes: `updatePhotoCaption`, `deletePhoto` (Task 3) ; `CAPTION_MAX`, `formatAddedOn`, `normalizeCaption` (Task 2) ; `ConfirmDialog`.
- Produces: `PhotoViewer({ cardId: string; photos: JournalPhoto[]; index: number; canEdit: boolean; onIndexChange: (i: number) => void; onClose: () => void; onPhotoUpdated: (photo: JournalPhoto) => void; onPhotoDeleted: (photoId: string) => void })`.

- [ ] **Step 1: Écrire les tests**

Créer `components/card/PhotoViewer.test.tsx` :

```tsx
// @vitest-environment jsdom
// components/card/PhotoViewer.test.tsx
// Visionneuse du journal (RG-23) : flèches, clavier, swipe, Escape, légende
// éditable, suppression confirmée.
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/journal-actions', () => ({ updatePhotoCaption: vi.fn(), deletePhoto: vi.fn() }));

import { PhotoViewer } from './PhotoViewer';
import { updatePhotoCaption, deletePhoto } from '@/lib/journal-actions';
import { ToastProvider } from '@/components/ui/ToastProvider';
import type { JournalPhoto } from '@/types';

const PHOTOS: JournalPhoto[] = [
  { id: 'p1', card_id: 'c1', caption: 'Avant', width: 10, height: 10, created_at: '2026-10-01T10:00:00Z', url: 'https://s/p1' },
  { id: 'p2', card_id: 'c1', caption: null, width: 10, height: 10, created_at: '2026-10-13T10:00:00Z', url: 'https://s/p2' },
];

function renderViewer(over: Partial<React.ComponentProps<typeof PhotoViewer>> = {}) {
  const props = {
    cardId: 'c1',
    photos: PHOTOS,
    index: 0,
    canEdit: true,
    onIndexChange: vi.fn(),
    onClose: vi.fn(),
    onPhotoUpdated: vi.fn(),
    onPhotoDeleted: vi.fn(),
    ...over,
  };
  render(<ToastProvider><PhotoViewer {...props} /></ToastProvider>);
  return props;
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('PhotoViewer — navigation', () => {
  it('dialogue plein écran, compteur, date d’ajout', () => {
    renderViewer();
    expect(screen.getByRole('dialog', { name: 'Photo 1 sur 2' })).toBeInTheDocument();
    expect(screen.getByText('Ajoutée le 1 octobre 2026')).toBeInTheDocument();
  });

  it('flèches et boutons, bornés aux extrémités', () => {
    const props = renderViewer();
    expect(screen.getByRole('button', { name: 'Photo précédente' })).toBeDisabled();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(props.onIndexChange).toHaveBeenCalledWith(1);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(props.onIndexChange).toHaveBeenCalledTimes(1);
  });

  it('swipe gauche → photo suivante ; petit glissement ignoré', () => {
    const props = renderViewer();
    const stage = screen.getByTestId('photo-viewer-stage');
    fireEvent.pointerDown(stage, { clientX: 300 });
    fireEvent.pointerUp(stage, { clientX: 290 });
    expect(props.onIndexChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(stage, { clientX: 300 });
    fireEvent.pointerUp(stage, { clientX: 200 });
    expect(props.onIndexChange).toHaveBeenCalledWith(1);
  });

  it('Escape ferme', () => {
    const props = renderViewer();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalled();
  });

  it('les flèches tapées dans la légende ne changent pas de photo', () => {
    const props = renderViewer();
    fireEvent.keyDown(screen.getByLabelText('Légende'), { key: 'ArrowRight' });
    expect(props.onIndexChange).not.toHaveBeenCalled();
  });
});

describe('PhotoViewer — légende', () => {
  it('enregistre la légende et remonte la photo mise à jour', async () => {
    (updatePhotoCaption as Mock).mockResolvedValue({});
    const props = renderViewer();

    fireEvent.change(screen.getByLabelText('Légende'), { target: { value: ' Après ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(props.onPhotoUpdated).toHaveBeenCalledWith({ ...PHOTOS[0], caption: 'Après' }));
    expect(updatePhotoCaption).toHaveBeenCalledWith('p1', 'c1', ' Après ');
  });

  it('erreur serveur affichée, photo inchangée', async () => {
    (updatePhotoCaption as Mock).mockResolvedValue({ error: 'Cette carte est en Réserve : son journal est gelé.' });
    const props = renderViewer();

    fireEvent.change(screen.getByLabelText('Légende'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('journal est gelé');
    expect(props.onPhotoUpdated).not.toHaveBeenCalled();
  });

  it('champ limité à 280 caractères', () => {
    renderViewer();
    expect(screen.getByLabelText('Légende')).toHaveAttribute('maxLength', '280');
  });

  it('lecture seule → légende affichée sans champ ni 🗑', () => {
    renderViewer({ canEdit: false });
    expect(screen.getByText('Avant')).toBeInTheDocument();
    expect(screen.queryByLabelText('Légende')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Supprimer la photo' })).not.toBeInTheDocument();
  });
});

describe('PhotoViewer — suppression', () => {
  it('confirmation avec les textes de la fiche, puis suppression', async () => {
    (deletePhoto as Mock).mockResolvedValue({});
    const props = renderViewer();

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la photo' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Supprimer la photo ?');
    expect(dialog).toHaveTextContent('Elle sera définitivement effacée.');
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));

    await waitFor(() => expect(props.onPhotoDeleted).toHaveBeenCalledWith('p1'));
    expect(deletePhoto).toHaveBeenCalledWith('p1', 'c1');
  });

  it('Escape pendant la confirmation ferme la confirmation, pas la visionneuse', () => {
    const props = renderViewer();
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la photo' }));

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(props.onClose).not.toHaveBeenCalled();
  });
});
```

Avant de lancer : vérifier dans `components/ui/ConfirmDialog.tsx` sur quel nœud l'écouteur `keydown` est posé (`window` ou `document`). Si c'est `document`, l'écouteur de la visionneuse doit aussi être sur `document` et les `fireEvent.keyDown(window, …)` ci-dessus deviennent `fireEvent.keyDown(document, …)`. Le bouton « Supprimer » de la confirmation peut entrer en conflit de nom avec « Supprimer la photo » : utiliser `within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Supprimer' })` si `getByRole` trouve deux boutons.

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run components/card/PhotoViewer.test.tsx`
Expected: FAIL, `Failed to resolve import "./PhotoViewer"`.

- [ ] **Step 3: Token z-index**

Dans `app/globals.css`, après `--z-modal: 40;` :

```css
  --z-viewer: 45; /* visionneuse du journal : au-dessus de l'inspecteur, sous les toasts et ConfirmDialog */
```

- [ ] **Step 4: Implémenter `components/card/PhotoViewer.tsx`**

```tsx
// components/card/PhotoViewer.tsx
// Visionneuse plein écran du journal (RG-23) : swipe (pointer events) et
// flèches entre les photos, Escape pour fermer, date d'ajout, légende
// éditable, 🗑 avec confirmation. Pendant la confirmation, le clavier
// appartient à ConfirmDialog (Escape ne ferme que la confirmation).
'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { updatePhotoCaption, deletePhoto } from '@/lib/journal-actions';
import { CAPTION_MAX, formatAddedOn, normalizeCaption } from '@/lib/journal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/ToastProvider';
import type { JournalPhoto } from '@/types';

const SWIPE_PX = 50;

interface PhotoViewerProps {
  cardId: string;
  photos: JournalPhoto[];
  index: number;
  canEdit: boolean;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  onPhotoUpdated: (photo: JournalPhoto) => void;
  onPhotoDeleted: (photoId: string) => void;
}

export function PhotoViewer({
  cardId, photos, index, canEdit, onIndexChange, onClose, onPhotoUpdated, onPhotoDeleted,
}: PhotoViewerProps) {
  const photo = photos[index];
  const { showToast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState(photo.caption ?? '');
  const [trackedId, setTrackedId] = useState(photo.id);
  const [pending, startTransition] = useTransition();
  const pointerStart = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Changement de photo : la légende en cours d'édition repart de la nouvelle.
  if (photo.id !== trackedId) {
    setTrackedId(photo.id);
    setDraft(photo.caption ?? '');
    setError(null);
  }

  const hasPrev = index > 0;
  const hasNext = index < photos.length - 1;

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (confirming) return;
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea')) return;
      if (e.key === 'ArrowLeft' && hasPrev) onIndexChange(index - 1);
      if (e.key === 'ArrowRight' && hasNext) onIndexChange(index + 1);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirming, hasPrev, hasNext, index, onClose, onIndexChange]);

  function handlePointerUp(clientX: number) {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (start === null) return;
    const dx = clientX - start;
    if (dx <= -SWIPE_PX && hasNext) onIndexChange(index + 1);
    else if (dx >= SWIPE_PX && hasPrev) onIndexChange(index - 1);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const result = await updatePhotoCaption(photo.id, cardId, draft);
        if (result.error) {
          setError(result.error);
          return;
        }
        const normalized = normalizeCaption(draft);
        onPhotoUpdated({ ...photo, caption: 'caption' in normalized ? normalized.caption : photo.caption });
        showToast('Légende enregistrée');
      } catch (err) {
        console.error('[PhotoViewer] updatePhotoCaption failed', err);
        setError('Légende non enregistrée — réessaie.');
      }
    });
  }

  function handleDelete() {
    setConfirming(false);
    setError(null);
    startTransition(async () => {
      try {
        const result = await deletePhoto(photo.id, cardId);
        if (result.error) {
          setError(result.error);
          return;
        }
        onPhotoDeleted(photo.id);
        showToast('Photo supprimée');
      } catch (err) {
        console.error('[PhotoViewer] deletePhoto failed', err);
        setError('Photo non supprimée — réessaie.');
      }
    });
  }

  const unchanged = draft.trim() === (photo.caption ?? '');
  const navButton =
    'flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/10 text-xl text-white transition-colors hover:bg-white/20 disabled:opacity-30';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} sur ${photos.length}`}
      className="fixed inset-0 z-[var(--z-viewer)] flex flex-col bg-ink/95 text-white"
    >
      <div className="flex items-center justify-between px-4 py-2">
        <span className="font-mono text-xs">{index + 1} / {photos.length}</span>
        <button ref={closeRef} type="button" aria-label="Fermer la visionneuse" onClick={onClose} className={navButton}>
          ×
        </button>
      </div>

      <div
        data-testid="photo-viewer-stage"
        className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center px-2 select-none"
        onPointerDown={e => { pointerStart.current = e.clientX; }}
        onPointerUp={e => handlePointerUp(e.clientX)}
        onPointerCancel={() => { pointerStart.current = null; }}
      >
        <img src={photo.url} alt={photo.caption ?? ''} draggable={false} className="max-h-full max-w-full object-contain" />
        <button
          type="button"
          aria-label="Photo précédente"
          disabled={!hasPrev}
          onClick={() => onIndexChange(index - 1)}
          className={`absolute left-2 top-1/2 -translate-y-1/2 ${navButton}`}
        >
          ‹
        </button>
        <button
          type="button"
          aria-label="Photo suivante"
          disabled={!hasNext}
          onClick={() => onIndexChange(index + 1)}
          className={`absolute right-2 top-1/2 -translate-y-1/2 ${navButton}`}
        >
          ›
        </button>
      </div>

      <div className="flex flex-col gap-2 px-4 pb-4 pt-2">
        <p className="text-xs text-white/70">{formatAddedOn(photo.created_at)}</p>
        {canEdit ? (
          <form onSubmit={handleSave} className="flex flex-col gap-2">
            <label htmlFor="photo-caption" className="text-xs text-white/70">Légende</label>
            <textarea
              id="photo-caption"
              value={draft}
              maxLength={CAPTION_MAX}
              rows={2}
              onChange={e => setDraft(e.target.value)}
              className="rounded-md bg-white/10 px-3 py-2 text-sm text-white placeholder:text-white/50"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-white/60">{draft.length}/{CAPTION_MAX}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-label="Supprimer la photo"
                  disabled={pending}
                  onClick={() => setConfirming(true)}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-md bg-white/10 transition-colors hover:bg-danger disabled:opacity-50"
                >
                  🗑
                </button>
                <button
                  type="submit"
                  disabled={pending || unchanged}
                  className="flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Enregistrer
                </button>
              </div>
            </div>
          </form>
        ) : (
          photo.caption && <p className="text-sm">{photo.caption}</p>
        )}
        {error && (
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">{error}</p>
        )}
      </div>

      {confirming && (
        <ConfirmDialog
          open
          title="Supprimer la photo ?"
          description="Elle sera définitivement effacée."
          confirmLabel="Supprimer"
          onConfirm={handleDelete}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
```

`setError(null)` dans le bloc « changement de photo » est un `setState` pendant le rendu, autorisé par React pour dériver un état d'une prop (même patron que `trackedStage` dans `CardInspector`).

- [ ] **Step 5: Brancher la visionneuse dans `CardJournal`**

Dans `components/card/CardJournal.tsx` : importer `PhotoViewer` ; ajouter l'état `const [viewerIndex, setViewerIndex] = useState<number | null>(null);` à côté de `busy` ; ajouter `onClick={() => setViewerIndex(i)}` sur le bouton `Ouvrir la photo {i + 1}` ; puis, juste avant le `</div>` final du rendu :

```tsx
      {viewerIndex !== null && photos[viewerIndex] && (
        <PhotoViewer
          cardId={cardId}
          photos={photos}
          index={viewerIndex}
          canEdit={canEdit}
          onIndexChange={setViewerIndex}
          onClose={() => setViewerIndex(null)}
          onPhotoUpdated={updated => setPhotos(current => current?.map(p => (p.id === updated.id ? updated : p)) ?? current)}
          onPhotoDeleted={photoId => {
            const remaining = photos.filter(p => p.id !== photoId);
            setPhotos(remaining);
            setViewerIndex(remaining.length === 0 ? null : Math.min(viewerIndex, remaining.length - 1));
          }}
        />
      )}
```

Ajouter dans `CardJournal.test.tsx` :

```tsx
  it('un clic sur une vignette ouvre la visionneuse ; supprimer la dernière photo la ferme', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1)] });
    const { deletePhoto } = await import('@/lib/journal-actions');
    (deletePhoto as Mock).mockResolvedValue({});
    const onCountChange = vi.fn();
    renderJournal({ onCountChange });

    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir la photo 1' }));
    expect(screen.getByRole('dialog', { name: 'Photo 1 sur 1' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la photo' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onCountChange).toHaveBeenLastCalledWith(0);
  });
```

(ajouter `within` à l'import de `@testing-library/react`).

- [ ] **Step 6: Lancer les tests**

Run: `npx vitest run components/card/PhotoViewer.test.tsx components/card/CardJournal.test.tsx && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add components/card/PhotoViewer.tsx components/card/PhotoViewer.test.tsx components/card/CardJournal.tsx components/card/CardJournal.test.tsx app/globals.css
git commit -m "feat: fullscreen photo viewer with swipe, caption edit and delete (RG-23)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Onglets « Quêtes · Journal (n) » dans l'inspecteur

**Files:**
- Modify: `components/card/CardInspector.tsx` (props, état d'onglet, rendu autour des sections Quêtes et Matériaux, description de suppression)
- Modify: `components/card/CardInspector.test.tsx` (mock du journal, test ligne 439, nouveaux tests)
- Modify: `components/card/a11y.test.tsx` (mock du journal)
- Modify: `app/exposition/page.tsx`, `app/pantheon/page.tsx` (compte de photos)
- Modify: `components/card/ExpositionClient.tsx`, `components/card/PantheonClient.tsx` (prop `photoCountById`, passer `photoCount`)
- Modify: tests `components/card/ExpositionClient*.test.tsx`, `components/card/PantheonClient.test.tsx` (mocks du journal)

**Interfaces:**
- Consumes: `CardJournal` (Tasks 7-8), `countPhotosByCard`, `deleteCardDescription` (Task 2).
- Produces: prop `photoCount?: number` (défaut 0) sur `CardInspector` ; prop `photoCountById?: Record<string, number>` (défaut `{}`) sur `ExpositionClient` et `PantheonClient`.

- [ ] **Step 1: Mettre à jour les tests**

Dans `components/card/CardInspector.test.tsx` et `components/card/a11y.test.tsx`, ajouter à côté des autres `vi.mock` :

```ts
vi.mock('@/lib/journal-actions', () => ({
  listCardPhotos: vi.fn(async () => ({ photos: [] })),
  preparePhotoUpload: vi.fn(),
  addPhoto: vi.fn(),
  updatePhotoCaption: vi.fn(),
  deletePhoto: vi.fn(),
}));
vi.mock('@/lib/photo-compress', () => ({ compressPhoto: vi.fn() }));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));
```

Dans `CardInspector.test.tsx`, le test « carte ARCHIVED avec 2 quêtes (jamais sortie de Base) → aucune barre de tabs » (ligne 439) vise la barre des stades : remplacer son assertion par

```ts
    expect(screen.queryByRole('tablist', { name: 'Stade affiché' })).not.toBeInTheDocument();
```

Puis ajouter :

```tsx
describe('Journal photo (RG-23, issue #161)', () => {
  it('onglets « Quêtes » (ouvert par défaut) et « Journal (n) »', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} photoCount={3} />);

    const tabs = within(screen.getByRole('tablist', { name: 'Contenu de la carte' })).getAllByRole('tab');
    expect(tabs.map(t => t.textContent)).toEqual(['Quêtes', 'Journal (3)']);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('region', { name: 'Quêtes' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Matériaux' })).toBeInTheDocument();
  });

  it('ouvrir Journal masque quêtes et matériel et charge le journal', async () => {
    const { listCardPhotos } = await import('@/lib/journal-actions');
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Journal (0)' }));

    expect(screen.queryByRole('region', { name: 'Quêtes' })).not.toBeInTheDocument();
    expect(await screen.findByText("Aucune photo. Garde une trace de l'avancement.")).toBeInTheDocument();
    expect(listCardPhotos).toHaveBeenCalledWith('card-1');
    expect(screen.getByLabelText('Ajouter des photos')).toBeInTheDocument();
  });

  it('carte ARCHIVED (Panthéon) : ajout autorisé (exception RG-06)', async () => {
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={[]} materials={[]} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Journal (0)' }));

    expect(await screen.findByLabelText('Ajouter des photos')).toBeInTheDocument();
  });

  it('suppression d’une carte ARCHIVED : la confirmation annonce les photos', () => {
    renderWithToast(
      <CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={[]} materials={[]} onClose={vi.fn()} photoCount={2} />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));

    expect(screen.getByRole('alertdialog')).toHaveTextContent('ainsi que ses 2 photos du journal.');
  });
});
```

Si `getByRole('region', { name: 'Quêtes' })` ne trouve rien, c'est que `<section aria-label>` n'est exposé comme `region` que s'il a un nom accessible — c'est le cas ici ; sinon utiliser `screen.getByLabelText('Quêtes')`.

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: FAIL sur les 4 nouveaux tests (pas de tablist « Contenu de la carte »), le reste PASS.

- [ ] **Step 3: Implémenter dans `CardInspector.tsx`**

Imports :

```ts
import { CardJournal } from '@/components/card/CardJournal';
import { deleteCardDescription } from '@/lib/journal';
```

Props (dans `CardInspectorProps`) :

```ts
  /** RG-23 : nombre de photos du journal (calculé côté serveur), pour « Journal (n) ». */
  photoCount?: number;
```

Signature : ajouter `photoCount = 0` au destructuring. État, après les autres `useState` :

```ts
  const [contentTab, setContentTab] = useState<'quests' | 'journal'>('quests');
  const [journalCount, setJournalCount] = useState(photoCount);
  const [trackedPhotoCount, setTrackedPhotoCount] = useState(photoCount);
  if (photoCount !== trackedPhotoCount) {
    setTrackedPhotoCount(photoCount);
    setJournalCount(photoCount);
  }
  // RG-23 : écriture en HAND et ARCHIVED, jamais en DECK (vérifié aussi côté serveur).
  const journalEditable = card.status === 'HAND' || card.status === 'ARCHIVED';
```

Rendu : juste avant `{/* Quests */}`, insérer la barre d'onglets, puis envelopper les deux sections existantes `Quêtes` et `Matériaux` dans un panneau rendu seulement si `contentTab === 'quests'`, et ajouter le panneau Journal :

```tsx
          <div role="tablist" aria-label="Contenu de la carte" className="flex gap-1 border-b border-surface-raised">
            {([
              ['quests', 'Quêtes'],
              ['journal', `Journal (${journalCount})`],
            ] as const).map(([tab, label]) => (
              <button
                key={tab}
                id={`inspector-tab-${tab}`}
                type="button"
                role="tab"
                aria-selected={contentTab === tab}
                aria-controls={`inspector-panel-${tab}`}
                onClick={() => setContentTab(tab)}
                className={[
                  '-mb-px flex min-h-11 items-center border-b-2 px-3 text-sm font-medium transition-colors',
                  contentTab === tab ? 'border-primary text-ink' : 'border-transparent text-muted hover:text-ink',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>

          {contentTab === 'quests' ? (
            <div id="inspector-panel-quests" role="tabpanel" aria-labelledby="inspector-tab-quests" className="flex flex-col gap-6">
              {/* sections « Quêtes » et « Matériaux » existantes, inchangées */}
            </div>
          ) : (
            <div id="inspector-panel-journal" role="tabpanel" aria-labelledby="inspector-tab-journal">
              <CardJournal key={card.id} cardId={card.id} canEdit={journalEditable} onCountChange={setJournalCount} />
            </div>
          )}
```

Déplacer les deux `<section>` existantes (`aria-label="Quêtes"` et `aria-label="Matériaux"`) **telles quelles** à la place du commentaire. Le panneau reprend `gap-6`, l'espacement du conteneur parent (`flex flex-1 flex-col gap-6 overflow-y-auto`), pour garder l'écart d'origine entre les deux sections.

Confirmation de suppression de carte : remplacer `description="Cette action est définitive. La carte et sa progression seront perdues."` par `description={deleteCardDescription(journalCount)}`.

`onCountChange={setJournalCount}` est stable (setter React), donc l'effet de `CardJournal` qui en dépend ne boucle pas.

- [ ] **Step 4: Compte de photos dans les pages Exposition et Panthéon, passé à l'inspecteur**

`app/exposition/page.tsx` — ajouter la requête au `Promise.all` existant (troisième entrée) :

```ts
  const [
    { data: quests, error: questsError },
    { data: materials, error: materialsError },
    { data: photos, error: photosError },
  ] = await Promise.all([
    supabase
      .from('quests')
      .select('*, quest_steps(*)')
      .in('card_id', cardIds)
      .order('sequence_order')
      .order('sequence_order', { foreignTable: 'quest_steps' }),
    supabase.from('materials').select('*').in('card_id', cardIds),
    // RG-23 : compte affiché dans l'onglet « Journal (n) ».
    supabase.from('card_photos').select('card_id').in('card_id', cardIds),
  ]);
  if (questsError) throw new Error(questsError.message);
  if (materialsError) throw new Error(materialsError.message);
  if (photosError) throw new Error(photosError.message);
```

`getExpositionData` renvoie `{ cards, dormantDaysById, photoCountById }` (`photoCountById: countPhotosByCard(photos ?? [])`, `{}` dans le retour « aucune carte »), son type de retour gagne `photoCountById: Record<string, number>`, et la page rend `<ExpositionClient initialCards={cards} dormantDaysById={dormantDaysById} photoCountById={photoCountById} />`. Import : `import { countPhotosByCard } from '@/lib/journal';`.

`app/pantheon/page.tsx` — même troisième entrée au `Promise.all` ; la garde devient `if (questsError || materialsError || photosError) return { cards: [], error: true, photoCountById: {} };`. Le type de retour devient `{ cards: CardFull[]; error: boolean; photoCountById: Record<string, number> }` et chaque `return` le renseigne (`{}` pour les erreurs et la liste vide, `countPhotosByCard(photos ?? [])` sinon). La page rend `<PantheonClient initialCards={cards} stats={computeCardStats(cards)} photoCountById={photoCountById} />`.

`ExpositionClient.tsx` : prop `photoCountById?: Record<string, number>` (défaut `{}`), et dans le `<CardInspector …>` : `photoCount={photoCountById[selectedCard.id] ?? 0}`.
`PantheonClient.tsx` : signature `PantheonClient({ initialCards, stats, photoCountById = {} }: { initialCards: CardFull[]; stats: CardStats; photoCountById?: Record<string, number> })`, et dans le `<CardInspector …>` : `photoCount={photoCountById[selected.id] ?? 0}`.

Les tests `ExpositionClient*.test.tsx` et `PantheonClient.test.tsx` rendent l'inspecteur en ouvrant une carte : y ajouter les trois mêmes `vi.mock` qu'au Step 1 (le panneau Journal n'étant pas ouvert, `listCardPhotos` n'est pas appelé, mais l'import du module `'use server'` réel tirerait `next/headers`).

- [ ] **Step 5: Lancer toute la suite**

Run: `npx vitest run && npx tsc --noEmit && npm run lint`
Expected: PASS partout, lint sans erreur.

- [ ] **Step 6: Commit**

```bash
git add app/exposition/page.tsx app/pantheon/page.tsx components/card/CardInspector.tsx components/card/ExpositionClient.tsx components/card/PantheonClient.tsx components/card/*.test.tsx
git commit -m "feat: quests and journal tabs in the card inspector (RG-23)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Parcours e2e du journal

**Files:**
- Modify: `e2e/helpers/admin.ts` (helpers photos)
- Create: `e2e/journal.spec.ts`

**Interfaces:**
- Consumes: tout le reste ; migration appliquée en prod (Task 1, Step 6).
- Produces (`e2e/helpers/admin.ts`) : `getCardPhotos(cardId: string): Promise<{ width: number; height: number; storage_path: string; caption: string | null }[]>`, `getCardActivity(cardId: string): Promise<string>`, `listJournalObjects(userId: string, cardId: string): Promise<string[]>`, `cleanupUserPhotos(userId: string): Promise<void>`.

- [ ] **Step 1: Helpers admin**

Ajouter en fin de `e2e/helpers/admin.ts` :

```ts
export async function getCardPhotos(
  cardId: string
): Promise<{ width: number; height: number; storage_path: string; caption: string | null }[]> {
  const { data, error } = await admin()
    .from('card_photos')
    .select('width, height, storage_path, caption')
    .eq('card_id', cardId)
    .order('created_at');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getCardActivity(cardId: string): Promise<string> {
  const { data, error } = await admin().from('cards').select('last_activity_at').eq('id', cardId).single();
  if (error || !data) throw new Error(error?.message ?? 'card not found');
  return data.last_activity_at as string;
}

export async function listJournalObjects(userId: string, cardId: string): Promise<string[]> {
  const { data, error } = await admin().storage.from('card-journal').list(`${userId}/${cardId}`);
  if (error) throw new Error(error.message);
  return (data ?? []).map(o => o.name);
}

// cleanupUserCards supprime les lignes via la clé service : la cascade SQL ne
// touche pas Storage. À appeler AVANT cleanupUserCards dans les specs du journal.
export async function cleanupUserPhotos(userId: string): Promise<void> {
  const bucket = admin().storage.from('card-journal');
  const { data: folders, error } = await bucket.list(userId);
  if (error) throw new Error(error.message);
  for (const folder of folders ?? []) {
    const { data: objects, error: listError } = await bucket.list(`${userId}/${folder.name}`);
    if (listError) throw new Error(listError.message);
    const paths = (objects ?? []).map(o => `${userId}/${folder.name}/${o.name}`);
    if (paths.length > 0) {
      const { error: removeError } = await bucket.remove(paths);
      if (removeError) throw new Error(removeError.message);
    }
  }
}
```

- [ ] **Step 2: Écrire la spec**

Créer `e2e/journal.spec.ts` :

```ts
// e2e/journal.spec.ts
// RG-23 (issue #161) : journal photo — ajout avec compression réelle (2400×1200
// → 1600×800), format illisible rejeté, légende, visionneuse, suppression,
// purge Storage à la suppression de la carte.
import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';
import {
  seedCard, seedArchivedCard, cleanupUserCards, cleanupUserPhotos, getUserIdByEmail,
  getCardPhotos, getCardActivity, listJournalObjects,
} from './helpers/admin';

let userId: string;
let jpeg: Buffer;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserPhotos(userId);
  await cleanupUserCards(userId);
  jpeg = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#4436c5' } }).jpeg().toBuffer();
});

test.afterEach(async () => {
  await cleanupUserPhotos(userId);
  await cleanupUserCards(userId);
});

function serverAction(page: Page, path: string) {
  return page.waitForResponse(
    resp => resp.request().method() === 'POST' && resp.url().includes(path) && resp.status() === 200
  );
}

test('Exposition : ajouter, légender, parcourir et supprimer une photo', async ({ page }) => {
  const old = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const cardId = await seedCard(userId, { status: 'HAND', name_base: 'Carte journal', last_activity_at: old });

  await page.goto('/exposition');
  await page.getByText('Carte journal').click();
  await page.getByRole('tab', { name: 'Journal (0)' }).click();
  await expect(page.getByText("Aucune photo. Garde une trace de l'avancement.")).toBeVisible();

  await page.getByLabel('Ajouter des photos').setInputFiles([
    { name: 'chantier.jpg', mimeType: 'image/jpeg', buffer: jpeg },
    { name: 'iphone.heic', mimeType: 'image/heic', buffer: Buffer.from('pas une image') },
  ]);

  await expect(page.getByText('Format non pris en charge — utilise JPEG, PNG ou WebP.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ouvrir la photo 1' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Journal (1)' })).toBeVisible();

  const [row] = await getCardPhotos(cardId);
  expect(row.width).toBe(1600);
  expect(row.height).toBe(800);
  expect(row.storage_path).toMatch(new RegExp(`^${userId}/${cardId}/[0-9a-f-]{36}\\.(webp|jpg)$`));
  expect(new Date(await getCardActivity(cardId)).getTime()).toBeGreaterThan(new Date(old).getTime());

  // Visionneuse : date d'ajout, légende persistée, Escape.
  await page.getByRole('button', { name: 'Ouvrir la photo 1' }).click();
  const viewer = page.getByRole('dialog', { name: 'Photo 1 sur 1' });
  await expect(viewer).toContainText('Ajoutée le');
  await viewer.getByLabel('Légende').fill('Mur porteur');
  await Promise.all([serverAction(page, '/exposition'), viewer.getByRole('button', { name: 'Enregistrer' }).click()]);
  await expect.poll(async () => (await getCardPhotos(cardId))[0]?.caption).toBe('Mur porteur');
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  // Suppression confirmée.
  await page.getByRole('button', { name: 'Ouvrir la photo 1' }).click();
  await page.getByRole('button', { name: 'Supprimer la photo' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('Supprimer la photo ?');
  await Promise.all([serverAction(page, '/exposition'), confirm.getByRole('button', { name: 'Supprimer', exact: true }).click()]);
  await expect(page.getByText("Aucune photo. Garde une trace de l'avancement.")).toBeVisible();
  await expect.poll(() => listJournalObjects(userId, cardId)).toEqual([]);
});

test('Panthéon : ajout autorisé, puis la suppression de la carte purge ses photos', async ({ page }) => {
  const cardId = await seedArchivedCard(userId, { name: 'Carte au Panthéon', questsTotal: 1, questsCompleted: 1 });

  await page.goto('/pantheon');
  await page.getByText('Carte au Panthéon').click();
  await page.getByRole('tab', { name: 'Journal (0)' }).click();
  await page.getByLabel('Ajouter des photos').setInputFiles({ name: 'fini.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await expect(page.getByRole('button', { name: 'Ouvrir la photo 1' })).toBeVisible();
  expect(await listJournalObjects(userId, cardId)).toHaveLength(1);

  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('ainsi que sa photo du journal.');
  await Promise.all([serverAction(page, '/pantheon'), confirm.getByRole('button', { name: 'Supprimer définitivement' }).click()]);

  await expect.poll(() => listJournalObjects(userId, cardId)).toEqual([]);
});
```

Au Panthéon, cliquer sur le nom déclenche le `onClick` de `CardBase` (ouverture de l'inspecteur), comme à l'Exposition. Le compteur `Journal (1)` après ajout vient de `onCountChange` (pas d'une revalidation) : il est immédiat.

- [ ] **Step 3: Lancer la spec en local**

Pré-requis : `.env.local` avec les variables e2e et la migration appliquée en prod (Task 1, Step 6).

Run: `npx playwright test e2e/journal.spec.ts`
Expected: 2 tests PASS. En cas d'échec sur `setInputFiles` (input `sr-only`), Playwright accepte un input invisible pour `setInputFiles` ; si l'erreur est « element is disabled », c'est que le chargement initial n'était pas fini : attendre d'abord le texte du journal vide.

- [ ] **Step 4: Commit**

```bash
git add e2e/helpers/admin.ts e2e/journal.spec.ts
git commit -m "test: e2e photo journal flow and storage purge (RG-23)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Documentation (critère de merge)

**Files:**
- Modify: `docs/features/journal-photo.md`
- Modify: `SPECS_FONCTIONNELLES.md` (en-tête de statut, RG-23)
- Modify: `ADR.md` (ADR-10 : statut ; nouvelle section « Prérequis de déploiement — issue #161 »)
- Modify: `CLAUDE.md` (section « Règles métier critiques », ligne RG-23)
- Modify: `lib/CLAUDE.md` (nouvelle entrée journal ; mention de `getUserOrError` qui renvoie `userId`)
- Modify: `components/card/CLAUDE.md` (nouvelle entrée onglets + visionneuse)

- [ ] **Step 1: Fiche `docs/features/journal-photo.md`**

- Parcours 4 : « date de prise » → « date d'ajout (« Ajoutée le … ») : la compression efface les métadonnées EXIF, la date de prise de vue n'est pas conservée ».
- Parcours 3 : préciser « progression par vignette = étape en cours (compression, envoi, enregistrement), envois un par un ».
- RG-23 « Format » : ajouter « repli JPEG si le navigateur n'encode pas le WebP ».
- Textes : ajouter la ligne « Carte en Réserve (refus serveur) | Cette carte est en Réserve : son journal est gelé. ».
- Modèle de données : `storage_path` → `{user_id}/{card_id}/{id}.webp` (ou `.jpg`), `unique` ; policy avec contrôle de propriété de la carte ; trigger de quota ; bucket 2 Mo, `image/webp` + `image/jpeg`.
- Cocher les critères d'acceptation couverts.

- [ ] **Step 2: `SPECS_FONCTIONNELLES.md`**

En-tête : RG-23 passe dans la liste des règles **implémentées** (« RG-22 ([#160]…) et RG-23 ([#161](https://github.com/ouro84/atrium/issues/161)) sont implémentées ; RG-24 à RG-26 … »). Dans la règle RG-23 (section « Nouvelles features »), remplacer « date de prise » par « date d'ajout » si le texte y figure.

- [ ] **Step 3: `ADR.md`**

ADR-10 : `**Statut :** Acceptée (#149), implémentée (#161).` Ajouter après la section « Prérequis de déploiement — issue #158 » :

```markdown
## Prérequis de déploiement — issue #161 (journal photo)

Appliquer la migration `20261013180000_card_journal.sql` (table `card_photos`, trigger de quota, bucket privé `card-journal` et ses policies `storage.objects`) **avant** le déploiement du code : sans elle, l'onglet Journal échoue et `deleteCard` ne peut plus lister le dossier Storage, donc **aucune carte ne peut être supprimée**. Additive, sans backfill : applicable en avance. Application : `npx supabase db push --linked`. Vérifier ensuite dans le dashboard Supabase (Storage) que le bucket `card-journal` est **privé**. Les e2e de la branche tournent contre la base de prod : la migration doit y être appliquée avant leur CI.
```

- [ ] **Step 4: `CLAUDE.md` racine**

Remplacer la puce RG-23 à RG-26 par :

```markdown
- **RG-23** : implémentée (#161) — journal photo (onglet « Journal (n) » de l'inspecteur, bucket privé `card-journal`) ; voir `lib/CLAUDE.md` et `components/card/CLAUDE.md`. Prérequis de déploiement bloquant : migration `card_journal` (`ADR.md`).
- **RG-24 à RG-26** (spécifiées, pas encore implémentées — fiches `docs/features/`) : découpage IA (RG-24), envoi Dodojo (RG-25), synchro retour Dodojo (RG-26).
```

- [ ] **Step 5: `lib/CLAUDE.md`**

Ajouter une entrée :

```markdown
**Journal photo (RG-23, issue #161, ADR-10)** — Pur dans `lib/journal.ts` (constantes, textes, `splitSelection`, `fitWithin`, `normalizeCaption` compté en points de code comme `char_length`), Server Actions dans `lib/journal-actions.ts` (`listCardPhotos`, `preparePhotoUpload`, `addPhoto`, `updatePhotoCaption`, `deletePhoto`), garde et Storage dans `lib/journal-storage.ts` (module ordinaire : `guardJournalCard`, `signPhotos`, `purgeCardPhotos`). **Envoi en deux temps, ligne insérée après l'envoi** : `preparePhotoUpload` vérifie statut (HAND/ARCHIVED, jamais DECK) et quota puis émet une URL d'envoi signée sans créer de ligne ; le navigateur envoie à Storage (`uploadToSignedUrl`) ; `addPhoto` recalcule le chemin (jamais reçu du client), insère, supprime l'objet si l'insert échoue, et appelle `touchCardActivity` (RG-22). **Quota garanti par le trigger SQL** `card_photos_quota` (verrou consultatif par carte, message `card_photos_quota_exceeded`), le count de `preparePhotoUpload` n'est qu'un pré-contrôle. **`deleteCard` lit le statut, purge le dossier `{user}/{card}/` (liste du dossier, pas des lignes : efface aussi l'orphelin d'un envoi interrompu), puis supprime la ligne** ; un échec de purge annule la suppression. Une cascade SQL ne touche jamais Storage : tout script ou helper qui supprime des cartes par la clé service doit purger le bucket d'abord (`cleanupUserPhotos` dans `e2e/helpers/admin.ts`). `getUserOrError` renvoie désormais `{ userId }` en cas de succès. Le mock `makeSupabase` simule Storage (option `storage`, propriété `_bucket`). Compression navigateur (`lib/photo-compress.ts`, WebP puis repli JPEG) non testable en jsdom : couverte par `e2e/journal.spec.ts`.
```

- [ ] **Step 6: `components/card/CLAUDE.md`**

Ajouter une entrée :

```markdown
**Onglets « Quêtes · Journal (n) » et visionneuse (RG-23, issue #161)** — `CardInspector` a une seconde tablist (`aria-label="Contenu de la carte"`) ; la tablist des stades garde `aria-label="Stade affiché"` — dans les tests, toujours nommer la tablist visée (`getByRole('tablist', { name })`). Le panneau Quêtes contient quêtes **et** matériel ; le panneau Journal monte `CardJournal` à la demande (chargement des URL signées à l'ouverture). Le compte `Journal (n)` vient de `photoCountById` (pages serveur, patron de `dormantDaysById`) puis de `onCountChange`. `PhotoViewer` (z-index `--z-viewer: 45`, au-dessus de l'inspecteur, sous toasts et `ConfirmDialog`) ignore le clavier pendant sa confirmation (sinon Escape fermerait les deux) et les flèches tapées dans la légende. Les tests de tout composant qui rend `CardInspector` doivent mocker `@/lib/journal-actions`, `@/lib/photo-compress` et `@/lib/supabase/client`.
```

- [ ] **Step 7: Vérification finale et commit**

Run: `npx vitest run && npx tsc --noEmit && npm run lint && npm run build`
Expected: tout vert, build OK.

```bash
git add docs/features/journal-photo.md SPECS_FONCTIONNELLES.md ADR.md CLAUDE.md lib/CLAUDE.md components/card/CLAUDE.md
git commit -m "docs: photo journal implemented (RG-23, #161)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 8: PR, CI, fusion**

Passer la PR brouillon (Task 1) en prête (`gh pr ready`), corps de PR via `mattpocock-skills:pr`, terminé par la ligne `🤖 Generated with [Claude Code](https://claude.com/claude-code)` et `Closes #161`. Attendre la CI verte (jobs unitaires, `rls-db`, e2e), puis fusion en squash (convention du projet), et passer l'issue #161 en « Done » sur le projet GitHub n°5.
