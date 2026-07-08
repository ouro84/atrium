# Design — Gestion des référentiels (catégories + mapping élément)

> Date : 2026-07-08
> Issue : [#35](https://github.com/ouro84/atrium/issues/35) — P4 : « chore: gestion des référentiels »
> Brainstormé avec l'utilisateur (superpowers:brainstorming) avant tout code.

## Contexte

Aujourd'hui, deux choses vivent en dur dans le code sans aucun référentiel géré :

1. **La liste des catégories** : `const CATEGORIES = [...]` hardcodée dans `app/atelier/page.tsx:6-9` (10 valeurs), affichée dans un `<select>`. `app/api/generate/route.ts` ne valide même pas la valeur reçue contre cette liste — n'importe quelle string non vide passe.
2. **Le mapping catégorie → élément** (`CardType` : `METAL | EARTH | PLANT | FIRE | WATER | LIGHTNING`) : inexistant en code. Le LLM décide seul du `type` de la carte via le prompt (`lib/gemini.ts`), sans contrainte déterministe liée à la catégorie choisie — deux cartes de la même catégorie peuvent recevoir des éléments différents.

Point clé découvert pendant l'exploration : **`category` n'est jamais persistée sur une carte**. C'est un input éphémère (Titre + Catégorie → prompt Gemini) ; seul le `type` résultant est stocké. Il n'y a donc aucune FK à gérer entre `cards` et un futur référentiel de catégories — le supprimer/modifier plus tard n'a aucun impact sur les cartes déjà créées.

Décisions prises en session de brainstorming (2026-07-08) :
- Le mapping catégorie → élément devient **figé et déterministe** en base — le LLM ne choisit plus `type`.
- Le référentiel est **global**, partagé entre tous les comptes (pas de RLS d'isolation par utilisateur) — cohérent avec une app solo, évite de dupliquer le modèle RLS existant pour un cas encore mono-utilisateur en pratique.
- Gestion via un **écran d'admin dédié** (`/admin/referentiels`), pas un fichier constants à éditer à la main.
- Soft delete (`is_active`) plutôt que suppression définitive comme mécanisme principal de retrait d'une catégorie de l'Atelier.
- Le `type` est **retiré du schema Gemini** — le LLM ne le produit plus du tout, le code l'injecte depuis le référentiel avant validation.

## 1. Règles métier (nouvelles / révisées)

### RG-04c (nouvelle)

> **RG-04c — Type déterminé par la catégorie, jamais par le LLM :** Chaque catégorie du référentiel `categories` a exactement un élément (`type`) associé, figé. À la création d'une carte, le `type` n'est pas généré par le LLM : il est résolu depuis `categories.element` en fonction de la catégorie saisie, puis injecté sur la carte générée avant validation. Une catégorie inconnue ou désactivée (`is_active = false`) bloque la génération (400).

### RG-09 (nouvelle) — Référentiel des catégories

> **RG-09 — Référentiel des catégories :** Les catégories de projet sont gérées dans une table `categories` (nom unique, élément associé, statut actif/inactif), globale à l'application (pas de scope par utilisateur). Seules les catégories actives apparaissent dans le select de l'Atelier. La désactivation (`is_active = false`) retire une catégorie de l'Atelier sans la supprimer ni affecter les cartes déjà créées (aucune FK entre `cards` et `categories` — la catégorie n'est jamais persistée sur une carte).

## 2. Modèle de données

### Migration `supabase/migrations/<timestamp>_categories.sql`

```sql
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  element    text not null check (element in ('METAL', 'EARTH', 'PLANT', 'FIRE', 'WATER', 'LIGHTNING')),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.categories enable row level security;

create policy "categories_authenticated_all" on public.categories
  for all
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

insert into public.categories (name, element) values
  ('Bricolage',    'EARTH'),
  ('Tech',         'LIGHTNING'),
  ('Jardinage',    'PLANT'),
  ('Cuisine',      'FIRE'),
  ('Électronique', 'LIGHTNING'),
  ('Menuiserie',   'EARTH'),
  ('Peinture',     'WATER'),
  ('Plomberie',    'WATER'),
  ('Électricité',  'LIGHTNING'),
  ('Autre',        'METAL');
```

Pas de `user_id`, pas de RLS d'isolation par compte (référentiel global, décision de session) — une seule policy `for all` ouverte à toute session authentifiée (`auth.uid() is not null`), même style que `public.cards`/`public.quests`/`public.materials` (`20260702120000_auth_rls.sql`), sans le scoping par `user_id`. Table `element`/`is_active` alignée sur `cards.type`/`cards.rarity` (`text` + `check`, pas d'enum Postgres dédié — le projet n'en utilise pas ailleurs).

### Types (`types/index.ts`)

```ts
export interface Category {
  id: string;
  name: string;
  element: CardType;
  is_active: boolean;
}
```

## 3. Pipeline de génération

### `lib/gemini.ts`

- `RESPONSE_SCHEMA` perd le champ `type` — le LLM ne le produit plus.
- `buildPrompt` ne mentionne plus « type parmi METAL, EARTH, PLANT, FIRE, WATER, LIGHTNING (selon la catégorie) ».
- `VALID_TYPES` et le check correspondant dans `validateGeneratedCard` disparaissent (plus rien à valider côté LLM sur ce champ).
- `generateCard` ne reçoit plus la responsabilité de poser `type` — cette responsabilité remonte à l'appelant (`route.ts`), qui l'injecte après génération et avant validation.

### `app/api/generate/route.ts`

1. Avant d'appeler `generateCard`, résout `category` → `element` via `select * from categories where name = category and is_active = true`.
2. Catégorie introuvable ou inactive → `400 { error: 'Catégorie invalide' }`, aucun appel LLM déclenché (même logique que la validation actuelle des champs avancés — pas d'appel gaspillé sur entrée invalide).
3. Après génération, injecte `type = element résolu` sur l'objet généré, **avant** `validateGeneratedCard` — même point d'insertion que `applyOverrides` (rareté/HP, issue #20, RG-04a/05). Peut réutiliser ou étendre `applyOverrides` pour cette injection, au choix de l'implémentation.

## 4. Écran d'admin `/admin/referentiels`

- **`app/admin/referentiels/page.tsx`** (Server Component) : fetch `categories` (toutes, actives + inactives, triées par `name`) → passe en props à un Client Component.
- **`components/admin/ReferentielsClient.tsx`** (Client Component, pattern `ExpositionClient`) : table nom / badge élément / statut actif-inactif / actions (éditer, activer-désactiver, supprimer) + formulaire d'ajout (nom + select élément).
- **`lib/referentials-actions.ts`** (`'use server'`) : `createCategory`, `updateCategory`, `toggleCategoryActive`, `deleteCategory` — retournent `{ error?: string }`, avec wrappers void pour les `<form action>` (pattern `exposition-actions.ts`, cf. piège CLAUDE.md sur `'use server'`/`'use client'`).
- **Accès** : protégé par le même garde que le reste de l'app (`middleware.ts`/`lib/auth-guard.ts`) — pas de rôle admin séparé, `/admin/referentiels` est une route authentifiée de plus.
- **Nav** : entrée « Référentiels » ajoutée dans `AppNav` (desktop `ul` + drawer mobile), pour rester découvrable.
- **Suppression définitive** : autorisée en plus du soft delete (pas de FK, donc pas de risque d'orphelin) — utile pour nettoyer une catégorie créée par erreur, distincte de la désactivation qui est le mécanisme principal de retrait de l'Atelier.

## 5. Atelier (`app/atelier/page.tsx`)

- Devient un Server Component mince : fetch `categories` où `is_active = true`, triées par `name`, passées en props à un nouveau **`AtelierForm.tsx`** (Client Component qui reprend la logique de formulaire actuelle).
- Retire entièrement `const CATEGORIES` (lignes 6-9 actuelles).
- Le `<select>` n'affiche que les catégories actives, dans l'ordre alphabétique (pas de champ d'ordre dédié — hors périmètre, voir §7).

## 6. Documentation à mettre à jour dans le même commit

- **`CLAUDE.md`** : nouvelle entrée piège « catégories ne sont plus hardcodées, référentiel `categories` en DB, `type` n'est plus une décision LLM » ; résumé des règles métier (RG-04c, RG-09).
- **`SPECS_FONCTIONNELLES.md`** : RG-04a (préciser que `type` est désormais dérivé du référentiel, pas du LLM), US-01 (le Given/When/Then mentionne la résolution catégorie → élément), nouvelle section RG-09.
- **`RELEASE_NOTES.md`** : entrée `[Unreleased]` décrivant le changement.

## 7. Hors périmètre

- Pas de champ d'ordre d'affichage personnalisé pour le select Atelier — tri alphabétique simple.
- Pas de rôle « admin » distinct — toute session authentifiée peut gérer le référentiel (cohérent avec l'app solo actuelle).
- Pas d'e2e dédié à l'écran `/admin/referentiels` pour ce MVP (usage auteur uniquement) — à ajouter plus tard si l'usage le justifie.
- Pas de migration de données existantes (aucune carte ne référence une catégorie, donc rien à rétro-peupler).
- Pas de gestion multi-langue ou d'icônes par catégorie.

## 8. Tests à adapter/ajouter

- `lib/gemini.test.ts` : retirer les assertions sur `type` dans `buildPrompt`/`RESPONSE_SCHEMA`/`VALID_TYPES`.
- `app/api/generate/route.test.ts` : catégorie active → `type` résolu correct et injecté ; catégorie inconnue/inactive → 400, pas d'appel LLM ; `type` toujours égal à la valeur du référentiel, indépendamment de toute valeur que le mock LLM pourrait renvoyer.
- Nouveaux tests pour `lib/referentials-actions.ts` (create/update/toggle/delete), mock Supabase partagé (`lib/__tests__/supabase-mock.ts`), pattern `lib/actions.test.ts`.
- Nouveau test composant pour `AtelierForm.tsx` (select alimenté par les catégories actives passées en props, plus de `CATEGORIES` hardcodé).
