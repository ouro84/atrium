# Journal photo — suivi (issue #177) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corriger les quatre points laissés par la revue finale du journal photo (#161) :
1. le compteur « Journal (n) » retombe à 0 après l'archivage ;
2. les refus définitifs sont muets et la vignette en erreur est impossible à retirer ;
3. les URL signées sont périmées après une heure ;
4. la visionneuse manque d'accessibilité.

**Architecture :** quatre corrections indépendantes du front et de la logique pure.
- **Point 1.** Le nombre de photos passé à l'inspecteur devient optionnel. L'absence de valeur signifie « inconnu » et ne remet plus le compteur à zéro.
- **Point 2.** `uploadPhoto` distingue un refus définitif (quota, carte gelée, carte introuvable, entrée invalide) d'un échec passager. `CardJournal` affiche la raison et permet de retirer toute vignette en échec.
- **Point 3.** Une image en erreur déclenche un rechargement de la liste, seulement si les URL ont pu expirer. Aucune boucle possible.
- **Point 4.** Un piège de Tab générique, la restauration du focus sur la vignette et le verrouillage du défilement sous la visionneuse.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, Vitest + Testing Library (jsdom).

**Spec:** issue #177 (critères d'acceptation) · `docs/features/journal-photo.md` (RG-23) · `components/card/CLAUDE.md`, `lib/CLAUDE.md` (entrées journal).

**Décisions prises avant le plan (2026-10-15, sans brainstorm, comportement attendu donné par l'issue) :**
- **Refus définitifs** = les messages serveur `JOURNAL_MESSAGES.quota`, `.frozen`, `.notFound` et `.invalid`. Tout le reste (réseau, Storage, base, compression) est passager.
- **Vignette refusée** : « Refusée » et un bouton ✕ (`aria-label` « Retirer la photo »). La raison s'affiche dans le toast du lot et dans l'attribut `title` de la vignette.
- **Vignette en échec passager** : « Échec », puis ↻ (`aria-label` « Réessayer l'envoi », inchangé) et ✕ « Retirer la photo » côte à côte. Ce sont des boutons icônes de 44 px, qui tiennent dans une vignette du tiers de la largeur sur mobile.
- **Retirer** libère immédiatement la place du quota local. C'est autorisé même pendant un lot en cours, car la boucle d'envoi ne relit que sa propre vignette.
- **Toast de fin de lot** : il réunit, dans cet ordre, le message de format, les raisons de refus distinctes et « n photo(s) non envoyée(s). ». `ToastProvider` n'affiche qu'un toast à la fois.
- **Rechargement sur URL périmée** : il n'a lieu que si le dernier chargement date d'au moins `SIGNED_URL_TTL_S − 5 min`. Une image réellement cassée avec une URL fraîche ne déclenche rien, d'où l'absence de boucle.
- **Focus** : à la fermeture de la visionneuse, le focus revient sur la vignette de la dernière photo vue. Si elle n'existe plus (photo supprimée), il revient sur la dernière vignette, sinon sur « Ajouter des photos ». `ConfirmDialog` n'est pas modifié.

## Global Constraints

- Branche `fix/journal-followups-177`, jamais de commit sur `main`, jamais de merge avant la CI verte.
- Commits `type: description` en anglais. Chaque message se termine par une ligne `Co-Authored-By:` nommant le modèle qui a écrit le commit.
- TypeScript strict, aucun `any`. Jamais de `try/catch` vide. `npx tsc --noEmit` : 0 erreur (les 3 erreurs préexistantes sont corrigées par la PR #176).
- Textes UI exacts : « Refusée », « Échec », `aria-label` « Retirer la photo », « Réessayer l'envoi » (apostrophe typographique, inchangée), « Journal (n) ».
- Cibles tactiles ≥ 44 px (`min-h-11 min-w-11`), Tailwind mobile-first, animations sous `motion-safe:` seulement.
- Tests de composants avec `fireEvent`, jamais `userEvent`. Environnement `// @vitest-environment jsdom`.
- Tout composant de test qui rend `CardInspector` mocke `@/lib/journal-actions`, `@/lib/photo-compress` et `@/lib/supabase/client` (déjà fait dans les fichiers existants).
- Aucune migration SQL, aucun changement de Server Action.

## Review Focus

1. **Deux images en erreur au même moment après expiration** : un seul rechargement. Test Task 3, « deux erreurs simultanées → un appel ».
2. **Retirer une vignette pendant que le lot continue** : la vignette suivante doit toujours s'envoyer, et la vignette retirée ne doit pas réapparaître. Test Task 2.
3. **Tab avec Maj sur le premier élément focalisable** de la visionneuse : le focus passe au dernier. Test Task 5.
4. **Fermer la visionneuse après avoir supprimé la seule photo** : le focus va sur « Ajouter des photos », pas sur `body`. Test Task 5.
5. **Le verrou de défilement** restaure la valeur `overflow` d'origine, même si elle n'était pas vide. Test Task 5.

---

### Task 1: Refus définitif dans l'orchestration d'envoi

**Files:**
- Modify: `lib/journal.ts` (ajout de `isDefinitiveRefusal`)
- Modify: `lib/journal.test.ts`
- Modify: `lib/journal-upload.ts` (nouvel état `rejected`)
- Modify: `lib/journal-upload.test.ts`

**Interfaces:**
- Produces (`lib/journal.ts`) : `isDefinitiveRefusal(message: string): boolean`.
- Produces (`lib/journal-upload.ts`) : `type UploadOutcome = { status: 'done' } | { status: 'unsupported' } | { status: 'rejected'; error: string } | { status: 'failed'; error: string }`.

- [ ] **Step 1: Créer la branche**

```bash
git checkout main && git pull --ff-only && git checkout -b fix/journal-followups-177
```

- [ ] **Step 2: Tests**

Ajouter à `lib/journal.test.ts` (importer `isDefinitiveRefusal`) :

```ts
describe('isDefinitiveRefusal', () => {
  it('quota, carte gelée, carte introuvable, entrée invalide → définitif', () => {
    for (const m of [JOURNAL_MESSAGES.quota, JOURNAL_MESSAGES.frozen, JOURNAL_MESSAGES.notFound, JOURNAL_MESSAGES.invalid]) {
      expect(isDefinitiveRefusal(m)).toBe(true);
    }
  });
  it('base, stockage, réseau ou code interne → passager', () => {
    for (const m of [JOURNAL_MESSAGES.db, JOURNAL_MESSAGES.storage, 'network', 'compression', 'Non authentifié']) {
      expect(isDefinitiveRefusal(m)).toBe(false);
    }
  });
});
```

Ajouter à `lib/journal-upload.test.ts` (importer `JOURNAL_MESSAGES` depuis `./journal`) :

```ts
  it('refus définitif à la préparation (quota) → « rejected » avec la raison', async () => {
    const d = deps({ prepare: vi.fn(async () => ({ error: JOURNAL_MESSAGES.quota })) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'rejected', error: JOURNAL_MESSAGES.quota });
    expect(d.upload).not.toHaveBeenCalled();
  });

  it('refus définitif à l’ajout (carte passée en Réserve) → « rejected »', async () => {
    const d = deps({ add: vi.fn(async () => ({ error: JOURNAL_MESSAGES.frozen })) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'rejected', error: JOURNAL_MESSAGES.frozen });
  });
```

Le test existant « refus serveur à la préparation (quota, gelé) → « failed » avec le message » attend `'12 photos max atteint.'` en `failed` : le remplacer par un message passager.

```ts
  it('erreur passagère à la préparation (base) → « failed » avec le message', async () => {
    const d = deps({ prepare: vi.fn(async () => ({ error: JOURNAL_MESSAGES.db })) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'failed', error: JOURNAL_MESSAGES.db });
    expect(d.upload).not.toHaveBeenCalled();
  });
```

- [ ] **Step 3: Vérifier l'échec**

Run: `npx vitest run lib/journal.test.ts lib/journal-upload.test.ts`
Expected: FAIL (`isDefinitiveRefusal` n'est pas exporté ; `rejected` attendu, `failed` reçu).

- [ ] **Step 4: Implémenter**

Dans `lib/journal.ts`, après `JOURNAL_MESSAGES` :

```ts
const DEFINITIVE_REFUSALS: ReadonlySet<string> = new Set([
  JOURNAL_MESSAGES.quota,
  JOURNAL_MESSAGES.frozen,
  JOURNAL_MESSAGES.notFound,
  JOURNAL_MESSAGES.invalid,
]);

/** Refus serveur qu'un nouvel essai ne peut pas lever (quota, carte gelée…) : on propose de retirer la photo, pas de réessayer. */
export function isDefinitiveRefusal(message: string): boolean {
  return DEFINITIVE_REFUSALS.has(message);
}
```

Dans `lib/journal-upload.ts` :

```ts
import { UnsupportedImageError, isDefinitiveRefusal, type PhotoFormat } from '@/lib/journal';
```

```ts
export type UploadOutcome =
  | { status: 'done' }
  | { status: 'unsupported' }
  | { status: 'rejected'; error: string }
  | { status: 'failed'; error: string };
```

et, dans `uploadPhoto`, remplacer les deux retours d'erreur serveur :

```ts
function serverRefusal(error: string): UploadOutcome {
  return isDefinitiveRefusal(error) ? { status: 'rejected', error } : { status: 'failed', error };
}
```

(fonction de module, au-dessus de `uploadPhoto`) puis :

```ts
    if ('error' in ticket) return serverRefusal(ticket.error);
```

```ts
    if (added.error) return serverRefusal(added.error);
```

L'échec d'envoi Storage (`sent.error`) reste `failed` : c'est une erreur passagère.

- [ ] **Step 5: Vérifier**

Run: `npx vitest run lib/journal.test.ts lib/journal-upload.test.ts && npx tsc --noEmit`
Expected: PASS, 0 erreur de type. `CardJournal` compile sans changement : tout ce qui n'est ni `done` ni `unsupported` y est traité comme un échec. Le traitement dédié de `rejected` arrive en Task 2.

- [ ] **Step 6: Commit**

```bash
git add lib/journal.ts lib/journal.test.ts lib/journal-upload.ts lib/journal-upload.test.ts docs/superpowers/plans/2026-10-15-journal-suivi-issue-177.md
git commit -m "feat: tell definitive journal upload refusals from transient failures (#177)"
```

---

### Task 2: Vignettes refusées et retirables dans `CardJournal`

**Files:**
- Modify: `components/card/CardJournal.tsx`
- Modify: `components/card/CardJournal.test.tsx`

**Interfaces:**
- Consumes: `UploadOutcome` avec `rejected` (Task 1).

- [ ] **Step 1: Tests**

Ajouter dans le `describe('CardJournal — ajout')` de `components/card/CardJournal.test.tsx` (helpers existants `renderJournal`, `files`, `photo`) :

```tsx
  it('refus définitif : vignette « Refusée » sans Réessayer, raison dans le toast, ✕ la retire', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    (uploadPhoto as Mock).mockResolvedValueOnce({ status: 'rejected', error: '12 photos max atteint.' });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(1) } });

    expect(await screen.findByText('12 photos max atteint.')).toBeInTheDocument();
    expect(screen.getByText('Refusée')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Réessayer l’envoi' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retirer la photo' }));
    expect(screen.queryByText('Refusée')).not.toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });

  it('échec passager : Réessayer et Retirer ; retirer libère la place du quota', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: Array.from({ length: 11 }, (_, i) => photo(i + 1)) });
    (uploadPhoto as Mock).mockResolvedValueOnce({ status: 'failed', error: 'network' });
    renderJournal();
    await screen.findByRole('button', { name: 'Ouvrir la photo 11' });

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(1) } });
    await screen.findByText('1 photo(s) non envoyée(s).');
    expect(screen.getByLabelText('Ajouter des photos')).toBeDisabled(); // 11 + 1 vignette = 12

    expect(screen.getByRole('button', { name: 'Réessayer l’envoi' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retirer la photo' }));

    expect(screen.queryByText('Échec')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Ajouter des photos')).toBeEnabled();
  });

  it('retirer une vignette en échec pendant que le lot continue : la suivante s’envoie quand même', async () => {
    (listCardPhotos as Mock).mockResolvedValueOnce({ photos: [] }).mockResolvedValue({ photos: [photo(1)] });
    let finishSecond: (v: { status: 'done' }) => void = () => {};
    (uploadPhoto as Mock)
      .mockResolvedValueOnce({ status: 'failed', error: 'network' })
      .mockImplementationOnce(() => new Promise(resolve => { finishSecond = resolve; }));
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(2) } });
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer la photo' }));
    finishSecond({ status: 'done' });

    expect(await screen.findByRole('button', { name: 'Ouvrir la photo 1' })).toBeInTheDocument();
    expect(screen.queryByText('Échec')).not.toBeInTheDocument();
  });

  it('toast de fin de lot : format, raisons de refus distinctes puis échecs, dans cet ordre', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    (uploadPhoto as Mock)
      .mockResolvedValueOnce({ status: 'unsupported' })
      .mockResolvedValueOnce({ status: 'rejected', error: 'Cette carte est en Réserve : son journal est gelé.' })
      .mockResolvedValueOnce({ status: 'rejected', error: 'Cette carte est en Réserve : son journal est gelé.' })
      .mockResolvedValueOnce({ status: 'failed', error: 'network' });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(4) } });

    expect(
      await screen.findByText(
        'Format non pris en charge — utilise JPEG, PNG ou WebP. Cette carte est en Réserve : son journal est gelé. 1 photo(s) non envoyée(s).'
      )
    ).toBeInTheDocument();
  });
```

Le test existant « échec → vignette en erreur avec Réessayer… » reste valable (Réessayer garde le même `aria-label`).

- [ ] **Step 2: Vérifier l'échec**

Run: `npx vitest run components/card/CardJournal.test.tsx`
Expected: FAIL sur les 4 nouveaux tests.

- [ ] **Step 3: Implémenter dans `components/card/CardJournal.tsx`**

Type de vignette :

```ts
type Tile = {
  key: number;
  file: File;
  previewUrl: string;
  state: UploadStep | 'error' | 'rejected' | 'done';
  /** Raison d'un refus définitif (affichée en title et dans le toast du lot). */
  reason?: string;
};
```

`setTileState` accepte la raison :

```ts
  function setTileState(key: number, state: Tile['state'], reason?: string) {
    commitTiles(tilesRef.current.map(t => (t.key === key ? { ...t, state, reason } : t)));
  }
```

Dans `runUploads`, remplacer la boucle et la construction du toast :

```ts
    let failed = 0;
    let unsupported = 0;
    let rejected = 0;
    // Raisons distinctes, pour le toast ; `rejected` compte les vignettes.
    const refusals: string[] = [];
    for (const tile of batch) {
      const outcome = await uploadPhoto(cardId, tile.file, UPLOAD_DEPS, step => setTileState(tile.key, step));
      if (outcome.status === 'done') setTileState(tile.key, 'done');
      else if (outcome.status === 'unsupported') {
        unsupported++;
        dropTiles(t => t.key === tile.key);
      } else if (outcome.status === 'rejected') {
        rejected++;
        if (!refusals.includes(outcome.error)) refusals.push(outcome.error);
        setTileState(tile.key, 'rejected', outcome.error);
      } else {
        failed++;
        setTileState(tile.key, 'error');
      }
    }
    // Un seul toast à la fois (ToastProvider) : format, refus définitifs, puis échecs passagers.
    const messages: string[] = [];
    if (unsupported > 0) messages.push(JOURNAL_MESSAGES.unsupportedFormat);
    messages.push(...refusals);
    if (failed > 0) messages.push(failedUploadsMessage(failed));
    if (messages.length > 0) showToast(messages.join(' '));
    if (batch.length - unsupported - rejected - failed > 0) await reloadAndDropDone();
```

(cette dernière ligne remplace l'ancienne condition de rechargement, qui ne retirait que `unsupported` et `failed`.)

`setTileState` est appelée sur une vignette éventuellement déjà retirée : `map` n'y touche pas, et la vignette ne réapparaît donc pas.

Ajouter le retrait :

```ts
  function handleRemove(tile: Tile) {
    dropTiles(t => t.key === tile.key);
  }
```

Rendu de la vignette : remplacer le bloc `tile.state === 'error' ? (…)` par :

```tsx
                {tile.state === 'error' || tile.state === 'rejected' ? (
                  <>
                    <span title={tile.reason}>{tile.state === 'rejected' ? 'Refusée' : 'Échec'}</span>
                    <div className="flex gap-1">
                      {tile.state === 'error' && (
                        <button
                          type="button"
                          aria-label="Réessayer l’envoi"
                          disabled={busy}
                          onClick={() => handleRetry(tile)}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-md bg-white/90 text-ink disabled:opacity-50"
                        >
                          ↻
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label="Retirer la photo"
                        onClick={() => handleRemove(tile)}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-md bg-white/90 text-ink"
                      >
                        ✕
                      </button>
                    </div>
                  </>
                ) : tile.state === 'done' ? (
```

- [ ] **Step 4: Vérifier**

Run: `npx vitest run components/card/CardJournal.test.tsx && npx tsc --noEmit && npm run lint`
Expected: PASS, 0 erreur de type, 0 erreur de lint.

- [ ] **Step 5: Commit**

```bash
git add components/card/CardJournal.tsx components/card/CardJournal.test.tsx
git commit -m "feat: show journal refusals and let failed tiles be removed (#177)"
```

---

### Task 3: Rechargement quand les URL signées ont pu expirer

**Files:**
- Modify: `lib/journal.ts` (ajout de `signedUrlsMayHaveExpired`)
- Modify: `lib/journal.test.ts`
- Modify: `components/card/CardJournal.tsx`
- Modify: `components/card/PhotoViewer.tsx` (prop `onImageError`)
- Modify: `components/card/CardJournal.test.tsx`, `components/card/PhotoViewer.test.tsx`

**Interfaces:**
- Produces (`lib/journal.ts`) : `URL_EXPIRY_MARGIN_MS = 300_000`, `signedUrlsMayHaveExpired(loadedAt: number, now: number): boolean`.
- Produces (`PhotoViewer`) : prop optionnelle `onImageError?: () => void`.

- [ ] **Step 1: Tests**

`lib/journal.test.ts` (importer `signedUrlsMayHaveExpired`, `SIGNED_URL_TTL_S`, `URL_EXPIRY_MARGIN_MS`) :

```ts
describe('signedUrlsMayHaveExpired', () => {
  const t0 = 1_000_000;
  it('chargées il y a 10 min → non', () => {
    expect(signedUrlsMayHaveExpired(t0, t0 + 10 * 60_000)).toBe(false);
  });
  it('exactement TTL − marge → oui', () => {
    expect(signedUrlsMayHaveExpired(t0, t0 + SIGNED_URL_TTL_S * 1000 - URL_EXPIRY_MARGIN_MS)).toBe(true);
  });
  it('une minute avant ce seuil → non', () => {
    expect(signedUrlsMayHaveExpired(t0, t0 + SIGNED_URL_TTL_S * 1000 - URL_EXPIRY_MARGIN_MS - 60_000)).toBe(false);
  });
});
```

`components/card/CardJournal.test.tsx`, nouveau `describe` :

```tsx
describe('CardJournal — URL signées périmées', () => {
  afterEach(() => vi.restoreAllMocks());

  it('image en erreur après 55 min → un seul rechargement, même pour deux erreurs simultanées', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1), photo(2)] });
    renderJournal();
    const [img1, img2] = (await screen.findAllByRole('button', { name: /Ouvrir la photo/ })).map(b => b.querySelector('img')!);

    now.mockReturnValue(1_000_000 + 55 * 60_000);
    fireEvent.error(img1);
    fireEvent.error(img2);

    await waitFor(() => expect(listCardPhotos).toHaveBeenCalledTimes(2));
    await new Promise(r => setTimeout(r, 0));
    expect(listCardPhotos).toHaveBeenCalledTimes(2);
  });

  it('image en erreur avec des URL fraîches → aucun rechargement (pas de boucle)', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1)] });
    renderJournal();
    const img = (await screen.findByRole('button', { name: 'Ouvrir la photo 1' })).querySelector('img')!;

    fireEvent.error(img);

    await new Promise(r => setTimeout(r, 0));
    expect(listCardPhotos).toHaveBeenCalledTimes(1);
  });
});
```

`components/card/PhotoViewer.test.tsx` :

```tsx
  it('erreur de chargement de l’image → onImageError', () => {
    const onImageError = vi.fn();
    renderViewer({ onImageError });
    fireEvent.error(screen.getByTestId('photo-viewer-stage').querySelector('img')!);
    expect(onImageError).toHaveBeenCalledTimes(1);
  });
```

- [ ] **Step 2: Vérifier l'échec**

Run: `npx vitest run lib/journal.test.ts components/card/CardJournal.test.tsx components/card/PhotoViewer.test.tsx`
Expected: FAIL sur les nouveaux tests.

- [ ] **Step 3: Implémenter**

`lib/journal.ts`, après `SIGNED_URL_TTL_S` :

```ts
/** Marge avant l'expiration des URL signées à partir de laquelle une image en erreur justifie un rechargement. */
export const URL_EXPIRY_MARGIN_MS = 5 * 60 * 1000;

/** Vrai si les URL signées chargées à `loadedAt` ont pu expirer à `now` (ms). */
export function signedUrlsMayHaveExpired(loadedAt: number, now: number): boolean {
  return now - loadedAt >= SIGNED_URL_TTL_S * 1000 - URL_EXPIRY_MARGIN_MS;
}
```

`components/card/CardJournal.tsx` :
- importer `signedUrlsMayHaveExpired` ;
- refs `const loadedAtRef = useRef(0);` et `const refreshingRef = useRef(false);` ;
- dans `applyResult`, sur succès, avant `setPhotos` : `loadedAtRef.current = Date.now();` ;
- nouveau gestionnaire :

```ts
  // URL signées d'une heure : une image en erreur recharge la liste, mais seulement si les URL ont pu expirer.
  // Une image réellement cassée avec une URL fraîche ne relance rien : pas de boucle.
  async function handleImageError() {
    if (refreshingRef.current || !signedUrlsMayHaveExpired(loadedAtRef.current, Date.now())) return;
    refreshingRef.current = true;
    try {
      await load();
    } finally {
      refreshingRef.current = false;
    }
  }
```

- sur l'`<img>` des vignettes : `onError={() => void handleImageError()}` ;
- sur `<PhotoViewer …>` : `onImageError={() => void handleImageError()}`.

Le `try/finally` sans `catch` est correct : `load()` ne lève jamais (`fetchPhotos` attrape tout).

`components/card/PhotoViewer.tsx` : ajouter `onImageError?: () => void` à `PhotoViewerProps` et au destructuring, et `onError={onImageError}` sur l'`<img>` de la scène.

- [ ] **Step 4: Vérifier**

Run: `npx vitest run lib/journal.test.ts components/card/CardJournal.test.tsx components/card/PhotoViewer.test.tsx && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/journal.ts lib/journal.test.ts components/card/CardJournal.tsx components/card/CardJournal.test.tsx components/card/PhotoViewer.tsx components/card/PhotoViewer.test.tsx
git commit -m "fix: reload journal photos when signed URLs may have expired (#177)"
```

---

### Task 4: Le compteur ne retombe plus à zéro après l'archivage

**Files:**
- Modify: `components/card/CardInspector.tsx` (`photoCount` optionnel = inconnu)
- Modify: `components/card/ExpositionClient.tsx`, `components/card/PantheonClient.tsx` (ne plus forcer `?? 0`)
- Modify: `components/card/CardInspector.test.tsx`

**Interfaces:**
- `CardInspector` prop `photoCount?: number`. `undefined` signifie « inconnu » : le compteur garde sa dernière valeur. Le nombre affiché au premier rendu reste 0 si la valeur est inconnue.

- [ ] **Step 1: Test**

Dans le `describe('Journal photo (RG-23, issue #161)')` de `components/card/CardInspector.test.tsx` :

```tsx
  it('#177 : la carte quitte la liste (archivée) → « Journal (n) » garde le dernier nombre connu', () => {
    const { rerender } = renderWithToast(
      <CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} photoCount={3} />
    );
    expect(screen.getByRole('tab', { name: 'Journal (3)' })).toBeInTheDocument();

    rerender(
      <ToastProvider>
        <CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={[]} materials={[]} onClose={vi.fn()} photoCount={undefined} />
      </ToastProvider>
    );

    expect(screen.getByRole('tab', { name: 'Journal (3)' })).toBeInTheDocument();
  });

  it('#177 : un nouveau nombre connu remplace l’ancien', () => {
    const { rerender } = renderWithToast(
      <CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} photoCount={3} />
    );
    rerender(
      <ToastProvider>
        <CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} photoCount={4} />
      </ToastProvider>
    );
    expect(screen.getByRole('tab', { name: 'Journal (4)' })).toBeInTheDocument();
  });
```

Vérifier que `renderWithToast` renvoie bien le résultat de `render` (il fait `return render(…)`).

- [ ] **Step 2: Vérifier l'échec**

Run: `npx vitest run components/card/CardInspector.test.tsx -t "#177"`
Expected: FAIL : « Journal (0) » s'affiche au lieu de « Journal (3) ».

- [ ] **Step 3: Implémenter**

`CardInspector.tsx` : le destructuring garde `photoCount` sans valeur par défaut (retirer `= 0`). Puis :

```ts
  const [journalCount, setJournalCount] = useState(photoCount ?? 0);
  const [trackedPhotoCount, setTrackedPhotoCount] = useState(photoCount);
  // undefined = nombre inconnu (carte sortie de la liste serveur, ex. archivée inspecteur ouvert) :
  // on garde le dernier nombre connu au lieu de retomber à 0 (#177).
  if (photoCount !== undefined && photoCount !== trackedPhotoCount) {
    setTrackedPhotoCount(photoCount);
    setJournalCount(photoCount);
  }
```

Mettre à jour la doc de la prop : `/** RG-23 : nombre de photos du journal (calculé côté serveur) ; undefined = inconnu, le dernier nombre est conservé. */`.

`ExpositionClient.tsx` : `photoCount={photoCountById[selectedCard.id]}`. `PantheonClient.tsx` : `photoCount={photoCountById[selected.id]}`.

- [ ] **Step 4: Vérifier**

Run: `npx vitest run components/card && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/card/CardInspector.tsx components/card/CardInspector.test.tsx components/card/ExpositionClient.tsx components/card/PantheonClient.tsx
git commit -m "fix: keep the journal count when the card leaves the list (#177)"
```

---

### Task 5: Accessibilité de la visionneuse (Tab, focus, défilement)

**Files:**
- Create: `components/ui/focus-trap.ts`
- Create: `components/ui/focus-trap.test.ts`
- Modify: `components/card/PhotoViewer.tsx`, `components/card/PhotoViewer.test.tsx`
- Modify: `components/card/CardJournal.tsx`, `components/card/CardJournal.test.tsx`

**Interfaces:**
- Produces (`components/ui/focus-trap.ts`) : `FOCUSABLE_SELECTOR: string`, `trapTab(e: KeyboardEvent, container: HTMLElement): void` (fait boucler Tab et Maj+Tab dans `container`).

- [ ] **Step 1: Tests**

Créer `components/ui/focus-trap.test.ts` :

```ts
// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { trapTab } from './focus-trap';

function setup() {
  document.body.innerHTML = `
    <div id="c"><button id="a">a</button><button id="b" disabled>b</button><textarea id="t"></textarea><button id="z">z</button></div>
    <button id="out">out</button>`;
  return document.getElementById('c')!;
}

function tab(shiftKey = false) {
  return new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true });
}

afterEach(() => { document.body.innerHTML = ''; });

describe('trapTab', () => {
  it('Tab sur le dernier → premier', () => {
    const c = setup();
    document.getElementById('z')!.focus();
    const e = tab();
    trapTab(e, c);
    expect(document.activeElement?.id).toBe('a');
    expect(e.defaultPrevented).toBe(true);
  });
  it('Maj+Tab sur le premier → dernier', () => {
    const c = setup();
    document.getElementById('a')!.focus();
    trapTab(tab(true), c);
    expect(document.activeElement?.id).toBe('z');
  });
  it('focus hors du conteneur → ramené au premier', () => {
    const c = setup();
    document.getElementById('out')!.focus();
    trapTab(tab(), c);
    expect(document.activeElement?.id).toBe('a');
  });
  it('au milieu → laisse le navigateur faire', () => {
    const c = setup();
    document.getElementById('t')!.focus();
    const e = tab();
    trapTab(e, c);
    expect(e.defaultPrevented).toBe(false);
  });
});
```

Dans `components/card/PhotoViewer.test.tsx` :

```tsx
  it('Tab reste dans la visionneuse (dernier → premier)', () => {
    renderViewer();
    const dialog = screen.getByRole('dialog');
    const focusables = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), textarea'));
    focusables[focusables.length - 1].focus();
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(document.activeElement).toBe(focusables[0]);
  });

  it('verrouille le défilement de la page et restaure la valeur d’origine', () => {
    document.body.style.overflow = 'scroll';
    const { unmount } = render(
      <ToastProvider>
        <PhotoViewer cardId="c1" photos={PHOTOS} index={0} canEdit onIndexChange={vi.fn()} onClose={vi.fn()} onPhotoUpdated={vi.fn()} onPhotoDeleted={vi.fn()} />
      </ToastProvider>
    );
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('scroll');
    document.body.style.overflow = '';
  });
```

(ajouter `render` à l'import de `@testing-library/react` s'il manque.)

Dans `components/card/CardJournal.test.tsx` :

```tsx
  it('#177 : fermer la visionneuse rend le focus à la vignette ouverte', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1), photo(2)] });
    renderJournal();
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir la photo 2' }));

    fireEvent.click(screen.getByRole('button', { name: 'Fermer la visionneuse' }));

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Ouvrir la photo 2' }));
  });

  it('#177 : seule photo supprimée → le focus va sur « Ajouter des photos »', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1)] });
    (deletePhoto as Mock).mockResolvedValue({});
    renderJournal();
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir la photo 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la photo' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(document.activeElement).toBe(screen.getByLabelText('Ajouter des photos'));
  });
```

- [ ] **Step 2: Vérifier l'échec**

Run: `npx vitest run components/ui/focus-trap.test.ts components/card/PhotoViewer.test.tsx components/card/CardJournal.test.tsx`
Expected: FAIL (module absent ; Tab non piégé ; overflow non verrouillé ; focus sur `body`).

- [ ] **Step 3: Implémenter `components/ui/focus-trap.ts`**

```ts
// components/ui/focus-trap.ts
// Piège de Tab pour les modales maison (visionneuse du journal, #177).
// ConfirmDialog garde sa version à deux boutons.

export const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** À appeler sur un keydown Tab : fait boucler le focus dans `container`. */
export function trapTab(e: KeyboardEvent, container: HTMLElement): void {
  if (e.key !== 'Tab') return;
  const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !container.contains(active)) {
    e.preventDefault();
    first.focus();
  } else if (e.shiftKey && active === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}
```

- [ ] **Step 4: `PhotoViewer.tsx`**

- `const dialogRef = useRef<HTMLDivElement>(null);` et `ref={dialogRef}` sur le `div role="dialog"` ;
- dans `onKeyDown`, juste après `if (confirming) return;` :

```ts
      if (e.key === 'Tab') {
        if (dialogRef.current) trapTab(e, dialogRef.current);
        return;
      }
```

(`confirming` vrai : ConfirmDialog garde son propre piège, la visionneuse n'intervient pas.)
- verrou de défilement :

```ts
  // aria-modal : la page derrière ne défile pas tant que la visionneuse est ouverte.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
```

- importer `trapTab` depuis `@/components/ui/focus-trap`.

- [ ] **Step 5: Restaurer le focus dans `CardJournal.tsx`**

- refs `const thumbRefs = useRef<(HTMLButtonElement | null)[]>([]);`, `const addInputRef = useRef<HTMLInputElement>(null);` et `const lastViewedRef = useRef<number | null>(null);` ;
- `ref={el => { thumbRefs.current[i] = el; }}` sur chaque bouton « Ouvrir la photo », `ref={addInputRef}` sur l'input de fichier ;
- tenir `lastViewedRef` à jour :
  - à l'ouverture : `onClick={() => { lastViewedRef.current = i; setViewerIndex(i); }}` ;
  - au changement de photo : `onIndexChange={i => { lastViewedRef.current = i; setViewerIndex(i); }}` ;
  - dans `onPhotoDeleted` : `lastViewedRef.current = remaining.length === 0 ? -1 : Math.min(viewerIndex, remaining.length - 1);` avant les `setState` existants. −1 signifie « plus de vignette », et l'effet ci-dessous se rabat alors sur l'input ;
- effet :

```ts
  // À la fermeture de la visionneuse, le focus revient sur la vignette de la dernière photo vue,
  // à défaut sur la dernière vignette, à défaut sur « Ajouter des photos » (#177).
  useEffect(() => {
    if (viewerIndex !== null || lastViewedRef.current === null || !photos) return;
    const target =
      thumbRefs.current[Math.min(lastViewedRef.current, photos.length - 1)] ?? addInputRef.current;
    lastViewedRef.current = null;
    target?.focus();
  }, [viewerIndex, photos]);
```

`thumbRefs.current` peut garder des entrées au-delà de `photos.length` après une suppression : l'index restreint par `photos.length - 1` les évite. Pour `photos.length === 0`, l'index vaut −1, donc `undefined`, et le focus va sur l'input.

- [ ] **Step 6: Vérifier**

Run: `npx vitest run components/ui components/card && npx tsc --noEmit && npm run lint`
Expected: PASS, 0 erreur.

- [ ] **Step 7: Commit**

```bash
git add components/ui/focus-trap.ts components/ui/focus-trap.test.ts components/card/PhotoViewer.tsx components/card/PhotoViewer.test.tsx components/card/CardJournal.tsx components/card/CardJournal.test.tsx
git commit -m "fix: trap focus, restore it and lock scroll in the journal viewer (#177)"
```

---

### Task 6: Documentation, vérification finale, PR

**Files:**
- Modify: `components/card/CLAUDE.md` (entrée « Onglets « Quêtes · Journal (n) » et visionneuse »)
- Modify: `lib/CLAUDE.md` (entrée « Journal photo »)
- Modify: `docs/features/journal-photo.md` (ligne « Échec d'envoi » du tableau des textes)

- [ ] **Step 1: Docs**

`components/card/CLAUDE.md`, ajouter à l'entrée journal :

> **#177** :
> - `photoCount` de `CardInspector` est optionnel. `undefined` signifie « inconnu » (carte sortie de la liste serveur) et garde le dernier nombre, alors que `?? 0` le remettrait à zéro.
> - Vignette « Refusée » (refus définitif, raison dans le toast et en `title`) ou « Échec » (↻ « Réessayer l'envoi »), toutes deux retirables par ✕ « Retirer la photo ».
> - Une image en erreur ne recharge la liste que si `signedUrlsMayHaveExpired`.
> - La visionneuse piège Tab (`components/ui/focus-trap.ts`, sauf pendant la confirmation) et verrouille le défilement de `body`. `CardJournal` rend le focus à la vignette vue, sinon à « Ajouter des photos ».

`lib/CLAUDE.md`, ajouter à l'entrée journal :

> `uploadPhoto` renvoie `rejected` (et non `failed`) pour un refus définitif, au sens de `isDefinitiveRefusal` : quota, carte gelée, carte introuvable, entrée invalide. Seul un échec passager propose « Réessayer ».

`docs/features/journal-photo.md`, tableau des textes : la ligne « Échec d'envoi » devient

```
| Échec d'envoi | Vignette « Échec » avec « Réessayer » et « Retirer » ; toast « {n} photo(s) non envoyée(s). » |
| Refus définitif (quota, carte gelée) | Vignette « Refusée » avec « Retirer » ; la raison du serveur dans le toast |
```

- [ ] **Step 2: Vérification complète**

Run: `npx vitest run && npx tsc --noEmit && npm run lint && npm run build`
Expected: tout vert. `tsc` : 0 erreur, à condition que la PR #176 soit fusionnée avant ; sinon, seules les 3 erreurs préexistantes restent.

- [ ] **Step 3: Commit, push, PR**

```bash
git add components/card/CLAUDE.md lib/CLAUDE.md docs/features/journal-photo.md
git commit -m "docs: journal follow-ups (#177)"
git push -u origin fix/journal-followups-177
```

PR avec `Closes #177`, corps via `mattpocock-skills:pr`. Fusion en squash quand la CI est verte (convention du projet), puis #177 passe en « Done » sur le projet n°5.
