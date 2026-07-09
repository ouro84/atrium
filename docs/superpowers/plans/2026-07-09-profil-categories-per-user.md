# Page Profil + Catégories per-user — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter une page `/profil` (identité + mot de passe + avatar + stats) et faire passer le référentiel `categories` d'un scope global à un scope par utilisateur (RLS + trigger de seed automatique).

**Architecture:** Migration SQL ajoute `user_id` + RLS propriétaire + trigger `after insert on auth.users` sur `categories` ; `components/admin/ReferentielsClient.tsx` est déplacé (inchangé côté logique) sous `components/profil/` ; deux nouveaux modules purs/actions (`lib/profile.ts`, `lib/profile-actions.ts`) alimentent un nouveau Client Component `IdentiteClient.tsx` ; `app/profil/page.tsx` remplace `app/admin/referentiels/page.tsx` et assemble les deux sections.

**Tech Stack:** Next.js App Router, TypeScript strict, Supabase (Postgres + RLS + Auth), Tailwind v4, Vitest + Testing Library.

## Global Constraints

- TypeScript strict partout — jamais de `any` pour contourner une erreur de type.
- Logique métier testable placée dans `lib/`, jamais recalculée inline dans un composant.
- Tout écran gère trois états minimum : loading, error, empty.
- Jamais de `try/catch` vide — toute erreur capturée est loggée (`console.error`) ou affichée.
- Mobile-first : classes Tailwind de base = mobile, `md:` = desktop.
- Erreurs Supabase dans un Server Component → toujours `throw new Error(error.message)`, jamais un `[]`/`null` silencieux.
- `.delete()` Supabase → toujours `{ count: 'exact' }`, vérifier `count !== null && count > 0`.
- Server Actions consommées par un `<form action>` doivent retourner `void` — wrapper dans un fichier `'use server'` séparé du fichier `'use client'` qui l'importe.
- Commits au format `type: description courte` (`feat:`/`fix:`/`chore:`/`refactor:`/`test:`/`docs:`).
- Toute modification de convention documentée dans `CLAUDE.md` doit être répercutée dans le même commit que le code qui la change.
- Toute communication avec l'utilisateur (pas le code/commits) se fait en français.

---

### Task 1: Migration SQL — catégories per-user + trigger de seed

**Files:**
- Create: `supabase/migrations/20260709000000_categories_per_user.sql`

**Interfaces:**
- Produces: table `public.categories` avec colonne `user_id uuid not null references auth.users(id) on delete cascade`, contrainte `unique (user_id, name)`, policy RLS `categories_owner_all` (`using (auth.uid() = user_id)`), fonction `public.handle_new_user_categories()` + trigger `on_auth_user_created_categories` sur `auth.users`.

- [ ] **Step 1: Écrire la migration**

```sql
-- supabase/migrations/20260709000000_categories_per_user.sql
-- Catégories per-user (issue #88) : le référentiel global de l'issue #35
-- devient scopé par utilisateur, avec seed automatique à l'inscription.
-- Voir docs/superpowers/specs/2026-07-09-profil-categories-per-user-design.md.

-- 1. Colonne user_id, nullable dans un premier temps (backfill ci-dessous)
alter table public.categories
  add column user_id uuid references auth.users(id) on delete cascade;

-- 2. Backfill : chaque utilisateur existant reçoit sa propre copie
--    des catégories globales actuelles (cross join volontaire).
insert into public.categories (name, element, is_active, user_id)
select c.name, c.element, c.is_active, u.id
from public.categories c
cross join auth.users u
where c.user_id is null;

-- 3. Purge des lignes globales pré-migration (user_id encore null)
delete from public.categories where user_id is null;

-- 4. user_id devient obligatoire
alter table public.categories alter column user_id set not null;

-- 5. Unicité du nom par utilisateur, plus globale
alter table public.categories drop constraint categories_name_key;
alter table public.categories add constraint categories_user_id_name_key unique (user_id, name);

-- 6. RLS : scope propriétaire, remplace la policy globale de l'issue #35
drop policy "categories_authenticated_all" on public.categories;

create policy "categories_owner_all" on public.categories
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 7. Seed automatique à l'inscription — même liste que la migration #35
create function public.handle_new_user_categories()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.categories (name, element, user_id) values
    ('Bricolage',    'EARTH',     new.id),
    ('Tech',         'LIGHTNING', new.id),
    ('Jardinage',    'PLANT',     new.id),
    ('Cuisine',      'FIRE',      new.id),
    ('Électronique', 'LIGHTNING', new.id),
    ('Menuiserie',   'EARTH',     new.id),
    ('Peinture',     'WATER',     new.id),
    ('Plomberie',    'WATER',     new.id),
    ('Électricité',  'LIGHTNING', new.id),
    ('Autre',        'METAL',     new.id);
  return new;
end;
$$;

create trigger on_auth_user_created_categories
  after insert on auth.users
  for each row execute function public.handle_new_user_categories();
```

- [ ] **Step 2: Appliquer la migration en local (nécessite Docker + Supabase CLI)**

Run: `supabase db reset`
Expected: la sortie liste toutes les migrations appliquées dans l'ordre, se termine par `Finished supabase db reset` (ou équivalent selon version CLI), sans erreur SQL. Si le stack local Supabase (Docker) n'est pas disponible dans cet environnement, sauter cette étape — la migration sera validée par le job CI `rls-db` (Task 8) et par un `supabase db reset` manuel avant merge.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260709000000_categories_per_user.sql
git commit -m "feat: catégories scopées par utilisateur (issue #88)"
```

---

### Task 2: Types + déplacement `ReferentielsClient` + chemins de revalidation

**Files:**
- Modify: `types/index.ts`
- Modify: `lib/referentiels-actions.ts`
- Modify: `lib/referentiels-actions.test.ts`
- Create: `components/profil/ReferentielsClient.tsx` (contenu identique à l'ancien)
- Create: `components/profil/ReferentielsClient.test.tsx` (contenu adapté)
- Delete: `components/admin/ReferentielsClient.tsx`
- Delete: `components/admin/ReferentielsClient.test.tsx`
- Modify: `components/atelier/AtelierForm.test.tsx`

**Interfaces:**
- Produces: `Category.user_id: string` (aligné sur `Card.user_id`) ; `components/profil/ReferentielsClient.tsx` exporte `ReferentielsClient` (même signature qu'avant : `{ initialCategories: Category[] }`).

- [ ] **Step 1: Ajouter `user_id` au type `Category`**

`types/index.ts` — remplacer :

```ts
export interface Category {
  id: string;
  name: string;
  element: CardType;
  is_active: boolean;
}
```

par :

```ts
export interface Category {
  id: string;
  user_id: string;
  name: string;
  element: CardType;
  is_active: boolean;
}
```

- [ ] **Step 2: Mettre à jour les littéraux `Category` de test pour rester valides côté type**

`components/atelier/AtelierForm.test.tsx` — remplacer :

```ts
const CATEGORIES: Category[] = [
  { id: 'cat-1', name: 'Bricolage', element: 'EARTH', is_active: true },
  { id: 'cat-2', name: 'Tech', element: 'LIGHTNING', is_active: true },
];
```

par :

```ts
const CATEGORIES: Category[] = [
  { id: 'cat-1', user_id: 'user-1', name: 'Bricolage', element: 'EARTH', is_active: true },
  { id: 'cat-2', user_id: 'user-1', name: 'Tech', element: 'LIGHTNING', is_active: true },
];
```

- [ ] **Step 3: Déplacer le composant vers `components/profil/`**

Créer `components/profil/ReferentielsClient.tsx` avec le contenu exact de `components/admin/ReferentielsClient.tsx` (seul le chemin change — voir le fichier existant pour le contenu complet : imports `useState`/`useTransition`, `createCategory`/`toggleCategoryActive`/`deleteCategory` depuis `@/lib/referentiels-actions`, `TYPE_LABELS` depuis `@/components/card/CardBase`, formulaire d'ajout + tableau + actions par ligne). Supprimer `components/admin/ReferentielsClient.tsx` une fois la copie faite.

- [ ] **Step 4: Déplacer et adapter le test du composant**

Créer `components/profil/ReferentielsClient.test.tsx` avec le contenu de `components/admin/ReferentielsClient.test.tsx`, en ajoutant `user_id: 'user-1'` à chaque littéral `Category` :

```ts
const CATEGORIES: Category[] = [
  { id: 'cat-1', user_id: 'user-1', name: 'Bricolage', element: 'EARTH', is_active: true },
  { id: 'cat-2', user_id: 'user-1', name: 'Menuiserie', element: 'EARTH', is_active: false },
];
```

Le reste du fichier (mocks, describes, assertions) reste identique — l'import `import { ReferentielsClient } from './ReferentielsClient';` reste relatif et valide après le déplacement. Supprimer `components/admin/ReferentielsClient.test.tsx` une fois la copie faite.

- [ ] **Step 5: Mettre à jour les chemins de revalidation dans les Server Actions**

`lib/referentiels-actions.ts` — dans les 4 fonctions (`createCategory`, `updateCategory`, `toggleCategoryActive`, `deleteCategory`), remplacer chaque occurrence de :

```ts
  revalidatePath('/admin/referentiels');
```

par :

```ts
  revalidatePath('/profil');
```

(`revalidatePath('/atelier')` reste inchangé dans les 3 fonctions qui l'appellent déjà.)

- [ ] **Step 6: Mettre à jour les assertions du test des Server Actions**

`lib/referentiels-actions.test.ts` — remplacer chaque `expect(revalidatePath).toHaveBeenCalledWith('/admin/referentiels');` par `expect(revalidatePath).toHaveBeenCalledWith('/profil');` (3 occurrences : R-03, R-06, R-08 ; R-09/R-10 n'assertent que sur `/atelier`/absence — vérifier qu'ils n'ont pas d'assertion `/admin/referentiels` à changer en relisant le fichier avant modification).

- [ ] **Step 7: Lancer les tests concernés**

Run: `npm run test:run -- referentiels-actions ReferentielsClient AtelierForm`
Expected: tous les tests passent (`PASS`), aucune régression.

- [ ] **Step 8: Vérifier le typage**

Run: `npx tsc --noEmit`
Expected: aucune erreur (en particulier aucune erreur « Property 'user_id' is missing » sur un littéral `Category`).

- [ ] **Step 9: Commit**

```bash
git add types/index.ts lib/referentiels-actions.ts lib/referentiels-actions.test.ts components/profil/ReferentielsClient.tsx components/profil/ReferentielsClient.test.tsx components/atelier/AtelierForm.test.tsx
git rm components/admin/ReferentielsClient.tsx components/admin/ReferentielsClient.test.tsx
git commit -m "refactor: déplace ReferentielsClient vers components/profil, categories.user_id (issue #88)"
```

---

### Task 3: Étendre le mock Supabase (`auth.updateUser` + utilisateur enrichi)

**Files:**
- Modify: `lib/__tests__/supabase-mock.ts`

**Interfaces:**
- Consumes: rien de nouveau (fichier de base).
- Produces: `MockSupabaseOptions.user` accepte désormais `{ id: string; email?: string; created_at?: string; user_metadata?: Record<string, unknown> } | null` ; `auth.updateUser` (nouveau `vi.fn`) résout `{ error: opts.updateUserError ?? null }` ; nouvelle option `updateUserError`.

- [ ] **Step 1: Étendre le type des options et ajouter `auth.updateUser`**

`lib/__tests__/supabase-mock.ts` — remplacer :

```ts
export type MockSupabaseOptions = {
  /** Utilisateur retourné par auth.getUser (null = non authentifié). */
  user?: { id: string } | null;
  /** File FIFO des résultats renvoyés à chaque `await` sur le query builder. */
  responses?: QueryResult[];
  /** Erreur renvoyée par auth.signOut. */
  signOutError?: unknown;
  /** Erreur renvoyée par auth.verifyOtp. */
  verifyOtpError?: unknown;
};
```

par :

```ts
export type MockUser = {
  id: string;
  email?: string;
  created_at?: string;
  user_metadata?: Record<string, unknown>;
};

export type MockSupabaseOptions = {
  /** Utilisateur retourné par auth.getUser (null = non authentifié). */
  user?: MockUser | null;
  /** File FIFO des résultats renvoyés à chaque `await` sur le query builder. */
  responses?: QueryResult[];
  /** Erreur renvoyée par auth.signOut. */
  signOutError?: unknown;
  /** Erreur renvoyée par auth.verifyOtp. */
  verifyOtpError?: unknown;
  /** Erreur renvoyée par auth.updateUser. */
  updateUserError?: unknown;
};
```

- [ ] **Step 2: Ajouter le mock `updateUser`**

Dans le même fichier, remplacer :

```ts
  const auth = {
    getUser: vi.fn(async () => ({ data: { user: opts.user ?? null } })),
    signOut: vi.fn(async () => ({ error: opts.signOutError ?? null })),
    verifyOtp: vi.fn(async () => ({ error: opts.verifyOtpError ?? null })),
  };
```

par :

```ts
  const auth = {
    getUser: vi.fn(async () => ({ data: { user: opts.user ?? null } })),
    signOut: vi.fn(async () => ({ error: opts.signOutError ?? null })),
    verifyOtp: vi.fn(async () => ({ error: opts.verifyOtpError ?? null })),
    updateUser: vi.fn(async () => ({ error: opts.updateUserError ?? null })),
  };
```

- [ ] **Step 3: Lancer la suite existante pour vérifier l'absence de régression**

Run: `npm run test:run -- actions.test referentiels-actions route.test confirm`
Expected: tous les tests déjà existants qui consomment `makeSupabase` passent toujours (`PASS`) — l'ajout est additif, aucune signature retirée.

- [ ] **Step 4: Commit**

```bash
git add lib/__tests__/supabase-mock.ts
git commit -m "test: étend le mock Supabase (auth.updateUser, utilisateur enrichi) pour le profil"
```

---

### Task 4: `lib/profile.ts` — initiales et couleur d'avatar (logique pure)

**Files:**
- Create: `lib/profile.ts`
- Create: `lib/profile.test.ts`

**Interfaces:**
- Produces: `getInitials(firstName?: string, lastName?: string, email?: string): string`, `getAvatarColor(userId: string): string` (retourne une classe Tailwind `bg-*` parmi une palette fixe de 6 couleurs).

- [ ] **Step 1: Écrire les tests d'abord**

Créer `lib/profile.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { getInitials, getAvatarColor, AVATAR_COLORS } from './profile';

describe('getInitials', () => {
  it('P-01 : prénom + nom → initiales majuscules', () => {
    expect(getInitials('Jean', 'Dupont', 'jean@test.local')).toBe('JD');
  });

  it('P-02 : prénom seul → 1re lettre du prénom + fallback vide ignoré', () => {
    expect(getInitials('Jean', undefined, 'jean@test.local')).toBe('J');
  });

  it('P-03 : ni prénom ni nom → 2 premières lettres de l’email en majuscules', () => {
    expect(getInitials(undefined, undefined, 'arnaud@test.local')).toBe('AR');
  });

  it('P-04 : rien du tout → chaîne vide', () => {
    expect(getInitials(undefined, undefined, undefined)).toBe('');
  });

  it('P-05 : espaces vides traités comme absents', () => {
    expect(getInitials('  ', '  ', 'jean@test.local')).toBe('JE');
  });
});

describe('getAvatarColor', () => {
  it('P-06 : déterministe — même userId → même couleur', () => {
    expect(getAvatarColor('user-abc')).toBe(getAvatarColor('user-abc'));
  });

  it('P-07 : retourne toujours une couleur de la palette fixe', () => {
    expect(AVATAR_COLORS).toContain(getAvatarColor('user-xyz'));
  });

  it('P-08 : deux userId différents peuvent donner des couleurs différentes', () => {
    const colors = new Set(['user-1', 'user-2', 'user-3', 'user-4', 'user-5', 'user-6', 'user-7'].map(getAvatarColor));
    expect(colors.size).toBeGreaterThan(1);
  });
});
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec (module inexistant)**

Run: `npm run test:run -- lib/profile.test.ts`
Expected: FAIL — `Cannot find module './profile'` (ou équivalent).

- [ ] **Step 3: Implémenter**

Créer `lib/profile.ts` :

```ts
export const AVATAR_COLORS = [
  'bg-primary',
  'bg-danger',
  'bg-water',
  'bg-fire',
  'bg-plant',
  'bg-earth',
] as const;

export function getInitials(firstName?: string, lastName?: string, email?: string): string {
  const first = (firstName ?? '').trim();
  const last = (lastName ?? '').trim();

  if (first || last) {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  }

  const trimmedEmail = (email ?? '').trim();
  return trimmedEmail.slice(0, 2).toUpperCase();
}

export function getAvatarColor(userId: string): string {
  let sum = 0;
  for (let i = 0; i < userId.length; i++) {
    sum += userId.charCodeAt(i);
  }
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}
```

Note : si les tokens `bg-water`/`bg-fire`/`bg-plant`/`bg-earth` n'existent pas dans `app/globals.css` (`@theme`), vérifier les classes de couleur réellement définies pour les éléments (`CardType`) — probablement déjà utilisées par `CardBase.tsx`/`CardBase.module.css`. Ouvrir `components/card/CardBase.tsx` et réutiliser les mêmes noms de classes Tailwind que celles déjà appliquées aux badges d'élément, pour rester cohérent avec le design system existant plutôt que d'inventer de nouveaux tokens.

- [ ] **Step 4: Lancer les tests, vérifier le succès**

Run: `npm run test:run -- lib/profile.test.ts`
Expected: PASS — 8/8 tests verts.

- [ ] **Step 5: Commit**

```bash
git add lib/profile.ts lib/profile.test.ts
git commit -m "feat: lib/profile — initiales et couleur d'avatar déterministes"
```

---

### Task 5: `lib/profile-actions.ts` — Server Actions identité + mot de passe

**Files:**
- Create: `lib/profile-actions.ts`
- Create: `lib/profile-actions.test.ts`

**Interfaces:**
- Consumes: `createClient` (`@/lib/supabase/server`), `getUserOrError` (`@/lib/actions`), `MockSupabase`/`makeSupabase` (`./__tests__/supabase-mock`, Task 3).
- Produces: `updateProfile(firstName: string, lastName: string): Promise<{ error?: string }>`, `updatePassword(password: string, confirmation: string): Promise<{ error?: string }>`.

- [ ] **Step 1: Écrire les tests d'abord**

Créer `lib/profile-actions.test.ts` :

```ts
// lib/profile-actions.test.ts
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));

import { updateProfile, updatePassword } from '@/lib/profile-actions';
import { createClient } from '@/lib/supabase/server';

const USER = { id: 'user-1' };

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('updateProfile', () => {
  it('PA-01 : sans session → erreur, pas d’updateUser', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);
    const res = await updateProfile('Jean', 'Dupont');
    expect(res.error).toBe('Non authentifié');
    expect(client.auth.updateUser).not.toHaveBeenCalled();
  });

  it('PA-02 : session valide → updateUser avec first_name/last_name', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    const res = await updateProfile('Jean', 'Dupont');
    expect(res).toEqual({});
    expect(client.auth.updateUser).toHaveBeenCalledWith({
      data: { first_name: 'Jean', last_name: 'Dupont' },
    });
  });

  it('PA-03 : erreur Supabase → message générique', async () => {
    const client = makeSupabase({ user: USER, updateUserError: { message: 'boom' } });
    useSupabase(client);
    const res = await updateProfile('Jean', 'Dupont');
    expect(res.error).toBe('Erreur base de données');
  });
});

describe('updatePassword', () => {
  it('PA-04 : sans session → erreur, pas d’updateUser', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);
    const res = await updatePassword('nouveaumdp123', 'nouveaumdp123');
    expect(res.error).toBe('Non authentifié');
    expect(client.auth.updateUser).not.toHaveBeenCalled();
  });

  it('PA-05 : confirmation ne correspond pas → erreur, pas d’updateUser', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    const res = await updatePassword('nouveaumdp123', 'autrechose');
    expect(res.error).toBe('La confirmation ne correspond pas');
    expect(client.auth.updateUser).not.toHaveBeenCalled();
  });

  it('PA-06 : mdp + confirmation identiques → updateUser({password})', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    const res = await updatePassword('nouveaumdp123', 'nouveaumdp123');
    expect(res).toEqual({});
    expect(client.auth.updateUser).toHaveBeenCalledWith({ password: 'nouveaumdp123' });
  });

  it('PA-07 : erreur Supabase → message générique', async () => {
    const client = makeSupabase({ user: USER, updateUserError: { message: 'boom' } });
    useSupabase(client);
    const res = await updatePassword('nouveaumdp123', 'nouveaumdp123');
    expect(res.error).toBe('Erreur base de données');
  });
});
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec**

Run: `npm run test:run -- lib/profile-actions.test.ts`
Expected: FAIL — `Cannot find module '@/lib/profile-actions'` (ou équivalent).

- [ ] **Step 3: Implémenter**

Créer `lib/profile-actions.ts` :

```ts
// lib/profile-actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/actions';

export async function updateProfile(
  firstName: string,
  lastName: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error } = await supabase.auth.updateUser({
    data: { first_name: firstName, last_name: lastName },
  });

  if (error) {
    console.error('[updateProfile]', error);
    return { error: 'Erreur base de données' };
  }

  return {};
}

export async function updatePassword(
  password: string,
  confirmation: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  if (password !== confirmation) {
    return { error: 'La confirmation ne correspond pas' };
  }

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    console.error('[updatePassword]', error);
    return { error: 'Erreur base de données' };
  }

  return {};
}
```

- [ ] **Step 4: Lancer les tests, vérifier le succès**

Run: `npm run test:run -- lib/profile-actions.test.ts`
Expected: PASS — 7/7 tests verts.

- [ ] **Step 5: Commit**

```bash
git add lib/profile-actions.ts lib/profile-actions.test.ts
git commit -m "feat: Server Actions updateProfile/updatePassword (issue #88)"
```

---

### Task 6: `components/profil/IdentiteClient.tsx` — identité, avatar, mdp, stats

**Files:**
- Create: `components/profil/IdentiteClient.tsx`
- Create: `components/profil/IdentiteClient.test.tsx`

**Interfaces:**
- Consumes: `getInitials`, `getAvatarColor` (`@/lib/profile`, Task 4), `updateProfile`, `updatePassword` (`@/lib/profile-actions`, Task 5).
- Produces: `IdentiteClient` — props `{ email: string; createdAt: string; firstName: string; lastName: string; archivedCount: number; activeCategoriesCount: number }`.

- [ ] **Step 1: Écrire le test d'abord**

Créer `components/profil/IdentiteClient.test.tsx` :

```tsx
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach, type Mock } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/profile-actions', () => ({
  updateProfile: vi.fn(),
  updatePassword: vi.fn(),
}));

import { IdentiteClient } from './IdentiteClient';
import { updateProfile, updatePassword } from '@/lib/profile-actions';

const PROPS = {
  email: 'jean.dupont@test.local',
  createdAt: '2026-01-15T00:00:00.000Z',
  firstName: 'Jean',
  lastName: 'Dupont',
  archivedCount: 3,
  activeCategoriesCount: 10,
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => cleanup());

describe('IdentiteClient — affichage', () => {
  it('I-01 : affiche les initiales, l’email et les stats', () => {
    render(<IdentiteClient {...PROPS} />);
    expect(screen.getByText('JD')).toBeInTheDocument();
    expect(screen.getByText('jean.dupont@test.local')).toBeInTheDocument();
    expect(screen.getByText(/3/)).toBeInTheDocument();
    expect(screen.getByText(/10/)).toBeInTheDocument();
  });
});

describe('IdentiteClient — formulaire identité', () => {
  it('I-02 : soumet updateProfile avec prénom/nom modifiés', async () => {
    (updateProfile as unknown as Mock).mockResolvedValue({});
    render(<IdentiteClient {...PROPS} />);

    const prenom = screen.getByLabelText('Prénom');
    await userEvent.clear(prenom);
    await userEvent.type(prenom, 'Jeanne');
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(updateProfile).toHaveBeenCalledWith('Jeanne', 'Dupont');
  });

  it('I-03 : affiche l’erreur retournée par updateProfile', async () => {
    (updateProfile as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    render(<IdentiteClient {...PROPS} />);

    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
  });
});

describe('IdentiteClient — formulaire mot de passe', () => {
  it('I-04 : soumet updatePassword avec le mdp et sa confirmation', async () => {
    (updatePassword as unknown as Mock).mockResolvedValue({});
    render(<IdentiteClient {...PROPS} />);

    await userEvent.type(screen.getByLabelText('Nouveau mot de passe'), 'nouveaumdp123');
    await userEvent.type(screen.getByLabelText('Confirmer le mot de passe'), 'nouveaumdp123');
    await userEvent.click(screen.getByRole('button', { name: 'Changer le mot de passe' }));

    expect(updatePassword).toHaveBeenCalledWith('nouveaumdp123', 'nouveaumdp123');
  });

  it('I-05 : affiche l’erreur retournée par updatePassword', async () => {
    (updatePassword as unknown as Mock).mockResolvedValue({ error: 'La confirmation ne correspond pas' });
    render(<IdentiteClient {...PROPS} />);

    await userEvent.type(screen.getByLabelText('Nouveau mot de passe'), 'a');
    await userEvent.type(screen.getByLabelText('Confirmer le mot de passe'), 'b');
    await userEvent.click(screen.getByRole('button', { name: 'Changer le mot de passe' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('La confirmation ne correspond pas');
  });
});
```

- [ ] **Step 2: Lancer le test, vérifier l'échec**

Run: `npm run test:run -- components/profil/IdentiteClient.test.tsx`
Expected: FAIL — `Cannot find module './IdentiteClient'`.

- [ ] **Step 3: Implémenter**

Créer `components/profil/IdentiteClient.tsx` :

```tsx
// components/profil/IdentiteClient.tsx
'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { getInitials, getAvatarColor } from '@/lib/profile';
import { updateProfile, updatePassword } from '@/lib/profile-actions';

type IdentiteClientProps = {
  email: string;
  createdAt: string;
  firstName: string;
  lastName: string;
  archivedCount: number;
  activeCategoriesCount: number;
};

export function IdentiteClient({
  email,
  createdAt,
  firstName,
  lastName,
  archivedCount,
  activeCategoriesCount,
}: IdentiteClientProps) {
  const [profileError, setProfileError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const initials = getInitials(firstName, lastName, email);
  const avatarColor = getAvatarColor(email);
  const memberSince = new Date(createdAt).toLocaleDateString('fr-FR', {
    year: 'numeric',
    month: 'long',
  });

  function handleProfileSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProfileError(null);
    const form = e.currentTarget;
    const first = (form.elements.namedItem('firstName') as HTMLInputElement).value.trim();
    const last = (form.elements.namedItem('lastName') as HTMLInputElement).value.trim();

    startTransition(async () => {
      const result = await updateProfile(first, last);
      if (result.error) setProfileError(result.error);
    });
  }

  function handlePasswordSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPasswordError(null);
    const form = e.currentTarget;
    const password = (form.elements.namedItem('password') as HTMLInputElement).value;
    const confirmation = (form.elements.namedItem('confirmation') as HTMLInputElement).value;

    startTransition(async () => {
      const result = await updatePassword(password, confirmation);
      if (result.error) {
        setPasswordError(result.error);
        return;
      }
      form.reset();
    });
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center gap-4">
        <span
          className={`flex h-16 w-16 items-center justify-center rounded-full font-display text-lg font-semibold text-white ${avatarColor}`}
        >
          {initials}
        </span>
        <div className="flex flex-col gap-0.5">
          <p className="text-sm text-ink">{email}</p>
          <p className="text-xs text-muted">Membre depuis {memberSince}</p>
        </div>
      </div>

      <div className="flex gap-6 text-sm">
        <p className="text-muted">
          <span className="font-display font-semibold text-ink">{archivedCount}</span> cartes au Panthéon
        </p>
        <p className="text-muted">
          <span className="font-display font-semibold text-ink">{activeCategoriesCount}</span> catégories actives
        </p>
      </div>

      <form onSubmit={handleProfileSubmit} className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="firstName" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
              Prénom
            </label>
            <input
              id="firstName"
              name="firstName"
              defaultValue={firstName}
              disabled={isPending}
              className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="lastName" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
              Nom
            </label>
            <input
              id="lastName"
              name="lastName"
              defaultValue={lastName}
              disabled={isPending}
              className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
            />
          </div>
        </div>
        {profileError && (
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
            {profileError}
          </p>
        )}
        <button
          type="submit"
          disabled={isPending}
          className="w-fit rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Enregistrer
        </button>
      </form>

      <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
              Nouveau mot de passe
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              disabled={isPending}
              className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirmation" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
              Confirmer le mot de passe
            </label>
            <input
              id="confirmation"
              name="confirmation"
              type="password"
              autoComplete="new-password"
              disabled={isPending}
              className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
            />
          </div>
        </div>
        {passwordError && (
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
            {passwordError}
          </p>
        )}
        <button
          type="submit"
          disabled={isPending}
          className="w-fit rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Changer le mot de passe
        </button>
      </form>
    </div>
  );
}
```

Note : `getAvatarColor` est appelé ici avec `email` (pas d'`id` utilisateur disponible côté props par choix de composant autonome) — c'est un choix délibéré pour garder le composant testable sans dépendre du `user.id` Supabase ; la fonction reste déterministe sur n'importe quelle chaîne stable.

- [ ] **Step 4: Lancer le test, vérifier le succès**

Run: `npm run test:run -- components/profil/IdentiteClient.test.tsx`
Expected: PASS — 5/5 tests verts.

- [ ] **Step 5: Commit**

```bash
git add components/profil/IdentiteClient.tsx components/profil/IdentiteClient.test.tsx
git commit -m "feat: IdentiteClient — avatar, identité, mot de passe, stats (issue #88)"
```

---

### Task 7: `app/profil/page.tsx` + suppression de `/admin/referentiels` + nav

**Files:**
- Create: `app/profil/page.tsx`
- Delete: `app/admin/referentiels/page.tsx`
- Modify: `components/ui/AppNav.tsx`
- Modify: `components/ui/AppNav.test.tsx`

**Interfaces:**
- Consumes: `ReferentielsClient` (`@/components/profil/ReferentielsClient`, Task 2), `IdentiteClient` (`@/components/profil/IdentiteClient`, Task 6), `Category` (`@/types`).

- [ ] **Step 1: Mettre à jour le test de nav (rouge avant le code)**

`components/ui/AppNav.test.tsx` — remplacer :

```ts
  it('le lien Référentiels est présent (desktop + drawer)', () => {
    render(<AppNav />);
    expect(screen.getAllByRole('link', { name: 'Référentiels' }).length).toBeGreaterThan(0);
  });
```

par :

```ts
  it('le lien Profil est présent (desktop + drawer)', () => {
    render(<AppNav />);
    expect(screen.getAllByRole('link', { name: 'Profil' }).length).toBeGreaterThan(0);
  });
```

- [ ] **Step 2: Run test, vérifier l'échec**

Run: `npm run test:run -- components/ui/AppNav.test.tsx`
Expected: FAIL — aucun lien nommé « Profil ».

- [ ] **Step 3: Mettre à jour `NAV_ITEMS`**

`components/ui/AppNav.tsx` — remplacer :

```ts
const NAV_ITEMS = [
  { href: '/exposition',         label: 'Exposition' },
  { href: '/reserve',            label: 'Réserve' },
  { href: '/pantheon',           label: 'Panthéon' },
  { href: '/admin/referentiels', label: 'Référentiels' },
] as const;
```

par :

```ts
const NAV_ITEMS = [
  { href: '/exposition', label: 'Exposition' },
  { href: '/reserve',    label: 'Réserve' },
  { href: '/pantheon',   label: 'Panthéon' },
  { href: '/profil',     label: 'Profil' },
] as const;
```

- [ ] **Step 4: Créer la page `/profil`**

```tsx
// app/profil/page.tsx
import { createClient } from '@/lib/supabase/server';
import { IdentiteClient } from '@/components/profil/IdentiteClient';
import { ReferentielsClient } from '@/components/profil/ReferentielsClient';
import type { Category } from '@/types';

export default async function ProfilPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Non authentifié');
  }

  const [{ data: categories, error: categoriesError }, archivedResult, activeResult] = await Promise.all([
    supabase.from('categories').select('*').order('name'),
    supabase.from('cards').select('*', { count: 'exact', head: true }).eq('status', 'ARCHIVED'),
    supabase.from('categories').select('*', { count: 'exact', head: true }).eq('is_active', true),
  ]);

  if (categoriesError) {
    throw new Error(categoriesError.message);
  }

  const metadata = (user.user_metadata ?? {}) as { first_name?: string; last_name?: string };

  return (
    <div className="mx-auto flex max-w-page flex-col gap-12 px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div>
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Profil</h1>
        <IdentiteClient
          email={user.email ?? ''}
          createdAt={user.created_at}
          firstName={metadata.first_name ?? ''}
          lastName={metadata.last_name ?? ''}
          archivedCount={archivedResult.count ?? 0}
          activeCategoriesCount={activeResult.count ?? 0}
        />
      </div>

      <div>
        <h2 className="font-display mb-6 text-lg font-semibold text-ink">Catégories</h2>
        <ReferentielsClient initialCategories={(categories ?? []) as Category[]} />
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Supprimer l'ancienne page admin**

```bash
git rm app/admin/referentiels/page.tsx
```

Vérifier avec `git status` qu'aucun autre fichier ne reste sous `app/admin/` — si le dossier est vide, il disparaît naturellement (Git ne traque pas les dossiers vides).

- [ ] **Step 6: Lancer les tests de nav**

Run: `npm run test:run -- components/ui/AppNav.test.tsx`
Expected: PASS.

- [ ] **Step 7: Build complet pour valider la nouvelle route**

Run: `npm run build`
Expected: build réussi, `app/profil` apparaît dans la sortie des routes générées, `app/admin/referentiels` n'apparaît plus.

- [ ] **Step 8: Commit**

```bash
git add app/profil/page.tsx components/ui/AppNav.tsx components/ui/AppNav.test.tsx
git commit -m "feat: page /profil (identité + catégories), remplace /admin/referentiels (issue #88)"
```

---

### Task 8: RLS integration — catégories per-user + trigger de seed

**Files:**
- Modify: `lib/__tests__/rls.integration.test.ts`

**Interfaces:**
- Consumes: `makeUser`, `admin` (helpers déjà définis en haut du fichier, inchangés).

- [ ] **Step 1: Remplacer le describe « RLS categories (global, authenticated-only) »**

Dans `lib/__tests__/rls.integration.test.ts`, remplacer entièrement le bloc :

```ts
describe.skipIf(!RUN)('RLS categories (global, authenticated-only)', () => {
  let user: { id: string; client: SupabaseClient };
  let categoryId: string;

  beforeAll(async () => {
    user = await makeUser(`cat-${Date.now()}@test.local`);
    const { data, error } = await user.client
      .from('categories')
      .insert({ name: `Test-${Date.now()}`, element: 'METAL' })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message ?? 'insert failed');
    categoryId = data.id;
  });

  afterAll(async () => {
    const a = admin();
    await a.from('categories').delete().eq('id', categoryId);
    await a.auth.admin.deleteUser(user.id);
  });

  it('un utilisateur authentifié peut lire les catégories', async () => {
    const { data } = await user.client.from('categories').select('*').eq('id', categoryId);
    expect(data?.length).toBe(1);
  });

  it('un client anonyme (non authentifié) ne peut pas lire les catégories', async () => {
    const anonClient = createClient(URL, ANON);
    const { data } = await anonClient.from('categories').select('*').eq('id', categoryId);
    expect(data).toEqual([]);
  });
});
```

par :

```ts
describe.skipIf(!RUN)('RLS categories (per-user, issue #88)', () => {
  let userA: { id: string; client: SupabaseClient };
  let userB: { id: string; client: SupabaseClient };
  let categoryId: string;

  beforeAll(async () => {
    userA = await makeUser(`cat-a-${Date.now()}@test.local`);
    userB = await makeUser(`cat-b-${Date.now()}@test.local`);
    const { data, error } = await userA.client
      .from('categories')
      .insert({ name: `Test-${Date.now()}`, element: 'METAL', user_id: userA.id })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message ?? 'insert failed');
    categoryId = data.id;
  });

  afterAll(async () => {
    const a = admin();
    await a.from('categories').delete().eq('user_id', userA.id);
    await a.from('categories').delete().eq('user_id', userB.id);
    await a.auth.admin.deleteUser(userA.id);
    await a.auth.admin.deleteUser(userB.id);
  });

  it('un nouvel utilisateur reçoit automatiquement les 10 catégories par défaut (trigger de seed)', async () => {
    const { data } = await userB.client.from('categories').select('name');
    expect(data?.length).toBe(10);
    expect(data?.map((c: { name: string }) => c.name)).toContain('Bricolage');
  });

  it('A peut lire sa propre catégorie créée manuellement', async () => {
    const { data } = await userA.client.from('categories').select('*').eq('id', categoryId);
    expect(data?.length).toBe(1);
  });

  it('B ne peut pas lire la catégorie de A', async () => {
    const { data } = await userB.client.from('categories').select('*').eq('id', categoryId);
    expect(data).toEqual([]);
  });

  it('B ne peut pas modifier la catégorie de A', async () => {
    await userB.client.from('categories').update({ is_active: false }).eq('id', categoryId);
    const { data } = await userA.client.from('categories').select('is_active').eq('id', categoryId).single();
    expect(data?.is_active).toBe(true);
  });

  it('un client anonyme ne peut pas lire les catégories', async () => {
    const anonClient = createClient(URL, ANON);
    const { data } = await anonClient.from('categories').select('*').eq('id', categoryId);
    expect(data).toEqual([]);
  });
});
```

- [ ] **Step 2: Lancer la suite RLS localement (si Docker + Supabase CLI disponibles)**

Run:

```bash
supabase start
eval "$(supabase status -o env | sed -n 's/^\(SUPABASE_[A-Z_]*\)="\(.*\)"$/export \1="\2"/p')"
export SUPABASE_LOCAL_URL="$SUPABASE_API_URL" SUPABASE_LOCAL_ANON_KEY="$SUPABASE_ANON_KEY" SUPABASE_LOCAL_SERVICE_KEY="$SUPABASE_SERVICE_ROLE_KEY"
npm run test:run -- rls.integration
```

Expected: PASS sur les 9 tests (4 existants sur `cards` + 5 nouveaux sur `categories`). Si le stack local n'est pas disponible dans cet environnement, cette étape est validée par le job CI `rls-db` (`ci.yml`) à la prochaine PR.

- [ ] **Step 3: Commit**

```bash
git add lib/__tests__/rls.integration.test.ts
git commit -m "test: RLS categories per-user + trigger de seed (issue #88)"
```

---

### Task 9: Documentation — CLAUDE.md, SPECS_FONCTIONNELLES.md, RELEASE_NOTES.md

**Files:**
- Modify: `CLAUDE.md`
- Modify: `SPECS_FONCTIONNELLES.md`
- Modify: `RELEASE_NOTES.md`

**Interfaces:** (aucune — documentation uniquement)

- [ ] **Step 1: Corriger le chemin dans le piège existant sur RG-04c**

`CLAUDE.md` — dans le paragraphe commençant par « **Type de carte = résolu depuis `categories`... » (issue #35, RG-04c) », remplacer :

```
`public.categories` (globale, RLS `auth.uid() is not null`, pas de scope par utilisateur) associe chaque catégorie à un `element` (`CardType`) figé, géré via l'écran `/admin/referentiels` (`lib/referentiels-actions.ts`).
```

par :

```
`public.categories` associe chaque catégorie à un `element` (`CardType`) figé, géré via la section Catégories de l'écran `/profil` (`lib/referentiels-actions.ts`) — **devenu scopé par utilisateur depuis l'issue #88, voir l'entrée dédiée ci-dessous**.
```

- [ ] **Step 2: Ajouter une nouvelle entrée piège juste après, dédiée au scope per-user**

`CLAUDE.md` — insérer immédiatement après le paragraphe modifié à l'étape 1 (avant l'entrée « **Stade d'évolution... ») :

```
**Catégories scopées par utilisateur, seed automatique à l'inscription (issue #88)** — Depuis la migration `20260709000000_categories_per_user.sql`, `categories` porte un `user_id` obligatoire (comme `cards`/`quests`/`materials`), l'unicité du nom est `(user_id, name)` (plus globale), et la policy RLS `categories_owner_all` remplace la policy `categories_authenticated_all` de l'issue #35 — un utilisateur ne voit et ne modifie que ses propres catégories. Un trigger `on_auth_user_created_categories` (fonction `security definer`, sinon la policy RLS bloquerait l'insert du seed lui-même) seed automatiquement les 10 catégories par défaut à l'inscription (`auth.users`). Aucun changement requis dans `app/api/generate/route.ts` ou `lib/referentiels-actions.ts` : les requêtes `.eq(...)` existantes restent identiques, RLS filtre déjà sur `auth.uid()` de façon transparente. `/admin/referentiels` a disparu ; la gestion des catégories vit désormais dans la section Catégories de `/profil` (`components/profil/ReferentielsClient.tsx`), aux côtés de l'identité (prénom/nom en `user_metadata`, changement de mot de passe sans re-saisie de l'ancien) — voir `docs/superpowers/specs/2026-07-09-profil-categories-per-user-design.md`.
```

- [ ] **Step 3: Mettre à jour le résumé RG-09**

`CLAUDE.md` — remplacer :

```
- **RG-09** : Référentiel des catégories global (`public.categories`), pas de scope par utilisateur, géré via `/admin/referentiels`.
```

par :

```
- **RG-09** : Référentiel des catégories scopé par utilisateur (`public.categories`, RLS propriétaire, seed automatique à l'inscription), géré via la section Catégories de `/profil`.
```

- [ ] **Step 4: Ajouter les nouveaux fichiers à la structure de dossiers cible**

`CLAUDE.md` — dans le bloc de structure de dossiers, ajouter une ligne pour la page profil à la suite de `pantheon/page.tsx` :

```
│   ├── pantheon/page.tsx       # Écran Panthéon (cartes ARCHIVED, stade réel + habillage Holo/Holo Suprême) — Server Component
│   ├── profil/page.tsx         # Écran Profil (identité + mdp + catégories per-user) — Server Component
```

Et dans `components/`, ajouter un bloc `profil/` à la suite de `card/` :

```
│   ├── card/
│   │   ├── CardBase.tsx             # Rendu visuel carte (tous états/stades)
│   │   ├── CardBase.module.css      # Effets visuels CSS
│   │   ├── CardInspector.tsx        # Drawer slide-over — flip recto/verso + quêtes/sous-étapes + matériel (Client Component)
│   │   ├── CardInspector.module.css # Effets flip recto/verso (CSS pur, issue #23)
│   │   └── ExpositionClient.tsx     # Grille Exposition avec state drawer (Client Component)
│   └── profil/
│       ├── IdentiteClient.tsx       # Identité + mdp + avatar + stats (Client Component, issue #88)
│       └── ReferentielsClient.tsx   # CRUD catégories per-user (déplacé depuis components/admin/, issue #88)
```

Et dans `lib/`, ajouter à la suite de `card-evolution.ts` :

```
│   ├── card-evolution.ts       # Calcul stade d'évolution (logique pure, testable)
│   ├── profile.ts              # Initiales + couleur d'avatar (logique pure, testable, issue #88)
│   ├── profile-actions.ts      # Server Actions updateProfile/updatePassword (issue #88)
```

- [ ] **Step 5: Mettre à jour `SPECS_FONCTIONNELLES.md`**

Remplacer la mention de chemin dans RG-04c :

```
> **RG-04c (issue #35)** : Le `type` (élément) n'est plus décidé par le LLM. Il est résolu depuis le référentiel `categories` (nom → élément figé), géré via `/admin/referentiels`. Une catégorie inconnue ou désactivée bloque la génération (400), avant tout appel LLM.
```

par :

```
> **RG-04c (issue #35)** : Le `type` (élément) n'est plus décidé par le LLM. Il est résolu depuis le référentiel `categories` (nom → élément figé) de l'utilisateur courant, géré via la section Catégories de `/profil` (issue #88). Une catégorie inconnue ou désactivée bloque la génération (400), avant tout appel LLM.
```

Remplacer RG-09 :

```
* **RG-09 — Référentiel des catégories :** Les catégories de projet sont gérées dans une table `categories`, globale (pas de scope par utilisateur, contrairement à `cards`/`quests`/`materials`). Chaque catégorie a un nom unique, un élément associé (fixe) et un statut actif/inactif. Seules les catégories actives apparaissent dans le select de l'Atelier. Aucune FK depuis `cards` — la catégorie n'est jamais persistée sur une carte, seul l'élément résultant l'est.
```

par :

```
* **RG-09 — Référentiel des catégories (per-user, issue #88) :** Les catégories de projet sont gérées dans une table `categories`, scopée par utilisateur (`user_id`, RLS propriétaire — comme `cards`/`quests`/`materials`). Chaque catégorie a un nom unique par utilisateur, un élément associé (fixe) et un statut actif/inactif. Un nouvel utilisateur reçoit automatiquement une copie des 10 catégories par défaut à l'inscription (trigger sur `auth.users`). Seules les catégories actives de l'utilisateur courant apparaissent dans le select de l'Atelier. Aucune FK depuis `cards` — la catégorie n'est jamais persistée sur une carte, seul l'élément résultant l'est.
```

- [ ] **Step 6: Ajouter une entrée `RELEASE_NOTES.md`**

Insérer sous `## [Unreleased]`, avant la première entrée existante :

```
### Page Profil + catégories per-user (issue #88)

- Nouvelle page `/profil` (remplace `/admin/referentiels`) : identité (prénom/nom en `user_metadata`, changement de mot de passe), avatar à initiales, stats perso (cartes archivées, catégories actives), et gestion des catégories.
- `categories` devient scopée par utilisateur (`user_id`, RLS propriétaire) au lieu de globale — chaque utilisateur existant a reçu sa propre copie des 10 catégories par défaut ; tout nouvel utilisateur les reçoit automatiquement via un trigger à l'inscription.
```

- [ ] **Step 7: Vérifier la cohérence visuelle des fichiers modifiés**

Run: `git diff CLAUDE.md SPECS_FONCTIONNELLES.md RELEASE_NOTES.md`
Expected: uniquement les blocs décrits ci-dessus sont modifiés, pas de conflit de formatage Markdown (indentation des listes, backticks fermés).

- [ ] **Step 8: Commit**

```bash
git add CLAUDE.md SPECS_FONCTIONNELLES.md RELEASE_NOTES.md
git commit -m "docs: catégories per-user + page /profil (issue #88)"
```

---

## Self-Review

**Couverture spec :**
- §2 (modèle de données catégories per-user) → Task 1.
- §3 (page `/profil`, sections Identité/Catégories) → Tasks 2, 6, 7.
- §3 identité & mot de passe → Tasks 5, 6.
- §5 (enrichissements : avatar, email lecture seule, date inscription, stats perso) → Tasks 4, 6, 7.
- §4 hors périmètre → respecté (aucun changement d'email, aucun rôle admin, aucun e2e dédié ajouté).
- §5/§6 documentation → Task 9.
- §6 tests → Tasks 2 (déplacement), 3 (mock), 4/5/6 (nouveaux modules), 8 (RLS).

**Cohérence de types :** `Category.user_id` (Task 2) est bien réutilisé sans changement de forme jusqu'à Task 8 (insert `user_id: userA.id`) ; `MockSupabaseOptions.user` (Task 3) reste `{ id: string }`-compatible pour tous les tests existants (propriétés ajoutées optionnelles) ; `updateProfile`/`updatePassword` (Task 5) ont des signatures identiques entre leur définition et leur consommation dans `IdentiteClient.tsx` (Task 6).

**Aucun placeholder** : chaque étape de code contient l'implémentation complète, chaque commande de test est exacte et accompagnée du résultat attendu.
