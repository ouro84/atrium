# Design — Page Profil + Catégories per-user

> Date : 2026-07-09
> Issue : [#88](https://github.com/ouro84/atrium/issues/88) — « Définir des vrais profils utilisateurs »
> Brainstormé avec l'utilisateur (superpowers:brainstorming) avant tout code.

## Contexte

L'issue #88 regroupe deux besoins traités ici dans un seul spec (décision de session — pas de fragmentation en deux issues/specs malgré des modèles de données distincts) :

1. Une page utilisateur pour modifier son mot de passe et renseigner prénom/nom — n'existe pas aujourd'hui (seul `/login` gère l'auth, sans notion de profil).
2. Le référentiel `categories` (issue #35, `docs/superpowers/specs/2026-07-08-referentiels-categories-design.md`) devient **scopé par utilisateur** au lieu de global — décision explicite de revenir sur RG-09 tel qu'écrit en session #35 (« pas de scope par utilisateur ») : l'app n'est plus mono-utilisateur en pratique, `/admin/referentiels` n'a jamais eu de garde « admin » distincte, n'importe quelle session authentifiée peut aujourd'hui modifier le référentiel partagé par tous.

Point clé confirmé pendant l'exploration : comme pour l'issue #35, aucune FK n'existe entre `cards` et `categories` (l'élément résultant est seul persisté sur la carte). Faire évoluer le scope de `categories` n'a donc aucun impact sur les cartes déjà créées.

Décisions prises en session de brainstorming (2026-07-09) :
- Catégories per-user : chaque nouvel utilisateur démarre avec une **copie des 10 catégories par défaut** (seed automatique), pas une liste vide.
- Utilisateurs déjà existants en prod : **chacun reçoit sa propre copie** des 10 catégories globales actuelles au moment de la migration (pas de reset à vide).
- `/admin/referentiels` disparaît : remplacée par une **page unique `/profil`** avec sections Identité et Catégories (pas deux pages séparées).
- Prénom/nom stockés dans `user_metadata` (Supabase Auth), **pas** de table `profiles` dédiée — pas de champ requêté/joint côté SQL pour l'instant.
- Changement de mot de passe depuis `/profil` : **pas** de re-saisie de l'ancien mot de passe (session déjà authentifiée, cohérent avec le flow `/reset-password` existant).
- Le flow « mot de passe oublié » sur `/login` (pré-auth) est **hors périmètre**, inchangé — distinct du changement de mot de passe post-connexion traité ici.
- Enrichissements `/profil` retenus : avatar initiales, email en lecture seule, date d'inscription, **et** stats perso (cartes archivées + catégories actives).

## 1. Règles métier (révisées)

### RG-09 (révisée)

> **RG-09 — Référentiel des catégories, per-user :** Les catégories de projet sont gérées dans une table `categories` scopée par utilisateur (`user_id`, RLS propriétaire — un utilisateur ne voit et ne modifie que ses propres catégories). Chaque catégorie a un nom unique **par utilisateur**, un élément associé (fixe) et un statut actif/inactif. Seules les catégories actives de l'utilisateur courant apparaissent dans le select de l'Atelier. Aucune FK depuis `cards` — la catégorie n'est jamais persistée sur une carte, seul l'élément résultant l'est. Un nouvel utilisateur reçoit automatiquement une copie des 10 catégories par défaut à l'inscription (trigger sur `auth.users`).

RG-04c (résolution catégorie → élément, issue #35) est inchangée dans son principe ; elle s'applique désormais aux catégories de l'utilisateur courant plutôt qu'à un référentiel global.

## 2. Modèle de données — catégories per-user

### Migration `supabase/migrations/<timestamp>_categories_per_user.sql`

```sql
-- 1. Colonne user_id, nullable dans un premier temps (backfill à suivre)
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

Notes :
- Si la base a zéro utilisateur au moment de la migration (dev/CI fraîchement seedé), l'étape 2 ne produit aucune ligne et l'étape 3 vide la table — comportement correct : le trigger (étape 7) prend le relais pour tout utilisateur créé après coup.
- `security definer` nécessaire : le trigger tourne dans le contexte d'insertion `auth.users`, hors session utilisateur classique — sans cette clause, la policy RLS `categories_owner_all` bloquerait l'insert du seed lui-même.
- Aucune migration de données côté `cards`/`quests`/`materials` — aucune FK vers `categories`.

### Types (`types/index.ts`)

`Category` gagne `user_id: string` (cohérent avec `Card`, déjà scopé).

### Code applicatif inchangé

`app/api/generate/route.ts` (résolution catégorie → élément) et `lib/referentiels-actions.ts` n'ont **aucune requête à modifier** : RLS filtre déjà sur `auth.uid()`, exactement comme pour `cards`/`quests`/`materials` — la scoping est transparente, pas de `.eq('user_id', ...)` à ajouter en dur.

## 3. Page `/profil`

Remplace intégralement `app/admin/referentiels/page.tsx` (supprimée). Server Component qui fetch :
- `categories` de l'utilisateur courant (comme avant, RLS transparente) ;
- `count` cartes `status = 'ARCHIVED'` ;
- `count` categories `is_active = true` ;
- l'utilisateur courant (`supabase.auth.getUser()`) pour email / `created_at` / `user_metadata`.

Deux sections passées à des Client Components :

### Section Identité — `components/profil/IdentiteClient.tsx`
- **Header** : avatar initiales + email (lecture seule) + « Membre depuis {date}» (`created_at` formaté `fr-FR`).
- **Stats perso** : deux compteurs (« N cartes au Panthéon », « N catégories actives »), simple affichage, pas d'interaction.
- **Formulaire identité** : prénom / nom → `updateProfile(formData)`.
- **Formulaire mot de passe** : nouveau mdp (+ confirmation) → `updatePassword(formData)`, sans champ « mot de passe actuel ».

### Section Catégories — `components/profil/ReferentielsClient.tsx`
- Déplacé depuis `components/admin/ReferentielsClient.tsx`, **logique interne inchangée** (table nom/badge élément/statut/actions + formulaire d'ajout) — seul le chemin du fichier change, la donnée qu'il reçoit est déjà scopée par RLS côté page.

### `lib/profile-actions.ts` (nouveau, `'use server'`)

```ts
updateProfile(formData): Promise<{ error?: string }>
// supabase.auth.updateUser({ data: { first_name, last_name } })

updatePassword(formData): Promise<{ error?: string }>
// valide confirmation === nouveau mdp côté serveur (400 sinon)
// supabase.auth.updateUser({ password })
```

Même pattern que `lib/exposition-actions.ts` : wrappers void séparés si besoin pour les `<form action>` (piège `'use server'`/`'use client'` déjà documenté dans `CLAUDE.md`).

### `lib/profile.ts` (nouveau, logique pure — testable sans navigateur)

```ts
getInitials(firstName?: string, lastName?: string, email?: string): string
// "Jean"+"Dupont" -> "JD" ; sans nom -> 2 premières lettres de l'email en majuscule

getAvatarColor(userId: string): string
// hash déterministe simple (somme des code points % N) -> une classe/couleur
// parmi une palette fixe (pas de génération aléatoire par render)
```

### Nav (`components/ui/AppNav.tsx`)

`NAV_ITEMS` : `{ href: '/admin/referentiels', label: 'Référentiels' }` → `{ href: '/profil', label: 'Profil' }`.

## 4. Hors périmètre

- Changement d'email — flow Supabase distinct (double confirmation), pas demandé dans #88.
- Flow « mot de passe oublié » sur `/login` — déjà existant, inchangé (confirmé en session).
- Rôle admin distinct pour `/profil` — reste une route authentifiée standard, comme `/admin/referentiels` avant elle.
- Ordre d'affichage personnalisé des catégories, icônes par catégorie — inchangé depuis #35.
- e2e dédié pour `/profil` — à ajouter plus tard si l'usage le justifie (même décision que #35 pour `/admin/referentiels`).

## 5. Documentation à mettre à jour dans le même commit

- **`CLAUDE.md`** :
  - Entrée piège existante sur RG-09/catégories globales → réviser pour refléter le scope per-user + trigger de seed + `security definer`.
  - Structure de dossiers cible : `app/admin/referentiels/` → `app/profil/`, `components/admin/` → `components/profil/`.
- **`SPECS_FONCTIONNELLES.md`** : RG-09 mise à jour (texte ci-dessus §1).
- **`RELEASE_NOTES.md`** : entrée `[Unreleased]`.

## 6. Tests à adapter/ajouter

- `lib/referentiels-actions.test.ts` + `components/admin/ReferentielsClient.test.tsx` → déplacés (`components/profil/ReferentielsClient.test.tsx`), assertions inchangées.
- `lib/__tests__/rls.integration.test.ts` : nouveau cas — utilisateur A ne voit pas les catégories de B (même pattern que `cards`) ; vérifier que la création d'un utilisateur déclenche le seed des 10 catégories via le trigger.
- Nouveaux tests `lib/profile.test.ts` (`getInitials`, `getAvatarColor` — cas sans prénom/nom, cas email seul).
- Nouveaux tests `lib/profile-actions.test.ts` (mock Supabase partagé, pattern `lib/actions.test.ts`) : `updateProfile` succès/erreur, `updatePassword` succès/erreur/confirmation ne matchant pas.
- Nouveau test composant `IdentiteClient.test.tsx` : soumission formulaires, affichage stats/avatar/date.
- `app/api/generate/route.test.ts` : aucun changement attendu (RLS transparente) — à vérifier en exécutant la suite existante après migration.
