# Design — Tuto pas à pas des tâches (issue #23)

> Date : 2026-07-03
> Backlog priorisé, ordre recommandé (issue #19) : #19 → #20 → **#23** → #21 → #22.
> Ce document couvre #23 uniquement. La qualité créative du prompt (noms/lore/robustesse renforcée) reste dans le périmètre de #21, qui dépend du schéma posé ici.

## Contexte

`quests.instruction_details` est aujourd'hui une string plate. #23 introduit des **sous-étapes cochables** par quête (`quest_steps`), avec auto-complétion réversible de la quête parente. RG-04 (stade d'évolution) continue de dériver du nombre de quêtes cochées — inchangé.

Décisions de cadrage actées en session de brainstorming (voir historique) :
- Le flip recto/verso vit **uniquement dans la preview carte de l'Inspector** (pas sur la grille `/hand`).
- Le verso est **visuel, non-interactif** : dos de carte thématique par Type (motif CSS) + résumé des 3 lores (Base/Nv1/Nv2).
- Déclenchement du flip : **clic sur la preview**.
- Une quête avec sous-étapes garde sa checkbox parente, **visible mais désactivée**, cochée automatiquement quand toutes les sous-étapes le sont.
- `instruction_details` reste affiché **en intro**, au-dessus des sous-étapes, quand une quête en a.
- Le LLM génère des sous-étapes **de façon optionnelle** (0 à N par quête) — conforme à RG-07. Le renforcement du prompt pour les rendre systématiques/riches est le périmètre de #21.

## 1. Modèle de données

### Migration `supabase/migrations/<timestamp>_quest_steps.sql`

```sql
create table public.quest_steps (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests(id) on delete cascade,
  sequence_order integer not null,
  label text not null,
  is_completed boolean not null default false
);

alter table public.quest_steps enable row level security;

create policy "quest_steps_owner_all" on public.quest_steps
  for all
  using (
    exists (
      select 1 from public.quests q
      join public.cards c on c.id = q.card_id
      where q.id = quest_steps.quest_id and c.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.quests q
      join public.cards c on c.id = q.card_id
      where q.id = quest_steps.quest_id and c.user_id = auth.uid()
    )
  );
```

Suit le pattern RLS existant (`quests_owner_all`, `materials_owner_all`) avec une jointure supplémentaire (`quest_steps` → `quests` → `cards`).

### Types (`types/index.ts`)

```ts
export interface QuestStep {
  id: string;
  quest_id: string;
  sequence_order: number;
  label: string;
  is_completed: boolean;
}
```

`Quest` gagne un champ optionnel `steps?: QuestStep[]` côté lecture (non stocké dans la table `quests`, assemblé au fetch).

### Fetch (pages serveur `/hand`, `/pantheon`, tout endroit qui charge `quests` pour l'Inspector)

Étendre le `select` Supabase pour inclure `quest_steps(*)`, mappé en `quest.steps` (trié par `sequence_order` côté client, comme c'est déjà fait pour `quests` dans `CardInspector`).

### Server action — `lib/actions.ts`

Nouvelle fonction :

```ts
export async function toggleQuestStep(
  stepId: string,
  questId: string,
  cardId: string,
  completed: boolean
): Promise<{ error?: string }>
```

Logique :
1. Auth guard (`getUserOrError`, identique aux actions existantes).
2. `update quest_steps set is_completed = completed where id = stepId`.
3. Refetch tous les `quest_steps` de `questId`. Si `steps.length > 0` : `quests.is_completed = steps.every(s => s.is_completed)` (réversible — US-23.4). Si `steps.length === 0`, ne touche pas `quests.is_completed` (chemin legacy, géré par `toggleQuest`).
4. Appelle le même bloc d'auto-archivage carte que `toggleQuest` (total/done sur `quests` du `cardId`, passage `ARCHIVED` si `done >= total`).
5. `revalidatePath('/hand')` (+ `/pantheon`, `/deck` si archivage, comme `toggleQuest`).

Le point 4 est extrait de `toggleQuest` dans un helper privé `maybeArchiveCard(supabase, cardId)` pour éviter la duplication entre les deux actions.

Pas de garde serveur explicite pour le gel RG-03 (DECK) : convention existante — `toggleQuest` n'en a pas non plus, le gel est assuré par `isClickable` dans `CardBase` (l'Inspector n'est atteignable que pour les cartes `HAND`/`ARCHIVED`).

## 2. Extension schéma Gemini (minimale — le renforcement complet est #21)

### `RESPONSE_SCHEMA` (`lib/gemini.ts`)

Ajout d'un champ `steps` optionnel dans chaque item de `quests` :

```ts
quests: {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      sequence_order:      { type: 'integer' },
      title:               { type: 'string' },
      instruction_details: { type: 'string' },
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            sequence_order: { type: 'integer' },
            label:          { type: 'string' },
          },
          required: ['sequence_order', 'label'],
        },
      },
    },
    required: ['sequence_order', 'title', 'instruction_details'], // 'steps' PAS requis
  },
},
```

### `validateGeneratedCard`

Ajout : pour chaque quête, si `steps` est présent, doit être un array d'objets `{sequence_order: number, label: string}` valides. Absent ou `[]` → valide (legacy, RG-07).

### `buildPrompt`

Une ligne ajoutée aux consignes existantes :
> "Pour les quêtes complexes, décompose en sous-étapes (`steps`) concrètes et cochables ; sinon omets `steps`."

Le travail de calibration/robustesse approfondi (bornes, richesse, cohérence granularité) reste le périmètre de #21.

### `GeneratedCard` type

`quests: Array<Pick<Quest, 'sequence_order' | 'title' | 'instruction_details'> & { steps?: Array<Pick<QuestStep, 'sequence_order' | 'label'>> }>`.

### Route `app/api/generate/route.ts`

L'insert des `quests` doit désormais `.select()` pour récupérer les `id` générés (actuellement l'insert n'a pas de `.select()`). Mapping par `sequence_order` pour associer chaque groupe de `steps` à son `quest_id`, puis insert `quest_steps`. Échec d'insert des `quest_steps` → rollback total (delete cascade sur la carte), cohérent avec le "tout ou rien" déjà appliqué à `materials`.

## 3. UI — `CardInspector`

### Flip recto/verso

Wrap du `<CardBase>` (preview 200px) dans un conteneur flip avec état local `const [flipped, setFlipped] = useState(false)`. CSS pur (ADR-03, zéro lib) :

```css
.flipContainer { perspective: 1000px; }
.flipInner {
  position: relative;
  transform-style: preserve-3d;
  transition: transform 500ms cubic-bezier(0.16, 1, 0.3, 1);
}
.flipInner[data-flipped='true'] { transform: rotateY(180deg); }
.front, .back { backface-visibility: hidden; position: absolute; inset: 0; }
.back { transform: rotateY(180deg); }

@media (prefers-reduced-motion: reduce) {
  .flipInner { transition: none; }
}
```

Déclenchement : clic/tap sur la preview → `setFlipped(f => !f)`. `role="button"`, `tabIndex={0}`, `aria-label="Retourner la carte"`, gestion clavier (Entrée/Espace) comme le pattern déjà utilisé dans `CardBase` (`handleKeyDown`).

### Verso

Nouveau composant ou variante interne : motif CSS abstrait par `card.type` (réutilise `TYPE_COLORS`, nouveau pattern radial/géométrique dédié au dos), + les 3 lores empilés (`lore_base`, `lore_nv1`, `lore_nv2`). `lore_nv1`/`lore_nv2` affichés grisés/masqués (`null` = pas encore débloqués, cohérent avec `getStageContent`).

### Section Quêtes (position inchangée, sous la preview)

Pour chaque quête :
- **Avec `steps.length > 0`** : checkbox parente `disabled`, `checked={quest.is_completed}` (dérivé, pas de handler `onChange` fonctionnel) ; `instruction_details` affiché en intro au-dessus de la liste ; sous-étapes indentées, triées par `sequence_order`, chacune avec une checkbox active appelant `toggleQuestStep(step.id, quest.id, card.id, !step.is_completed)`.
- **Sans steps (legacy ou LLM n'en a pas généré)** : comportement actuel inchangé, checkbox active → `toggleQuest`.

## Règles de gestion

- **RG-07 (nouveau)** : chaque quête a 0..N sous-étapes (`quest_steps`). Une quête est `is_completed = true` **SSI** toutes ses sous-étapes sont cochées (auto, réversible). Une quête sans sous-étape → coche au niveau quête (inchangé). RG-04 continue de dériver du count de quêtes cochées.
- **RG-03 (rappel)** : sous-étapes gelées en lecture seule quand la carte est en `DECK` (assuré par la même gate `isClickable` que le reste de l'Inspector).

## Tests

**Unit (Vitest)**
- `maybeArchiveCard` / logique d'auto-complétion : toutes sous-étapes cochées → quête complète ; décoche une → quête incomplète. Une quête sans sous-étape n'est jamais ciblée par `toggleQuestStep` (pas de steps à cocher) — son cycle de vie reste géré par `toggleQuest` seul, inchangé.
- `validateGeneratedCard` étendu : `steps` absent/vide → valide ; `steps` malformé → invalide.
- `getStage` retesté via le flux sous-étapes (déjà couvert, pas de régression attendue — même contrat `questsCompleted/questsTotal`).

**Intégration**
- *(Supabase local, `rls.integration.test.ts` ou nouveau fichier)* : `toggleQuestStep` propage `is_completed` sur la quête parente ; cascade delete `quest_steps` à la suppression de quête/carte ; RLS bloque l'accès cross-user sur `quest_steps`.
- *(jsdom + RTL)* `CardInspector.test.tsx` : flip recto↔verso (clic + clavier), sous-étapes cochables, checkbox parente disabled+dérivée, `prefers-reduced-motion` respecté (pas de transition), carte DECK → Inspector inatteignable (déjà couvert par `isClickable`).
- `app/api/generate/route.test.ts` : insert `quest_steps` mappé par `sequence_order`, rollback total si insert `quest_steps` échoue.

**e2e (Playwright)**
- Cocher toutes les sous-étapes d'une quête → quête cochée → progression/stade mis à jour → à 100% passage Panthéon (chaîne US-05 existante).
- Carte DECK : verso non interactif (Inspector inatteignable).

## Hors périmètre (#23)

- Renforcement créatif/robustesse approfondi du prompt (bornes strictes, richesse garantie) → **#21**.
- UI responsive desktop/mobile → **#22**, indépendant.
