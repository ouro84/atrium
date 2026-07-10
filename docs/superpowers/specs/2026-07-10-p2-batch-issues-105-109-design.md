# Batch P2 — interview produit du 2026-07-09 (issues #105-#109)

> Date : 2026-07-10
> Issues : #105, #106, #107, #108, #109 — 5 features P2, remontées en interview produit du 2026-07-09
> Brainstormé avec l'utilisateur (superpowers:brainstorming) avant tout code.
> Contrairement au batch P1 (#99-#104), ces tickets **partagent une migration** et un peu de code (voir Notes transverses) — l'ordre d'implémentation n'est pas totalement libre.

---

## Constat transverse — données jamais persistées

`cards` ne stocke aujourd'hui que le résultat LLM final (`name_base`, `type`, `rarity`, `hp`...). Trois choses utilisées par ce batch n'existent dans aucune colonne :
- la **catégorie** choisie à l'Atelier (seul l'`element` résolu — RG-04c — est persisté, jamais le nom de catégorie lui-même) ;
- le **titre** du projet tapé par l'utilisateur ;
- les **options avancées** (rareté forcée / durée / commentaire, issue #20) ;
- une **date d'archivage** (`cards.created_at` est la seule date en base — date de création, jamais mise à jour).

Décisions prises en session (voir questions posées) : on comble ces trous par migration plutôt que d'approximer ou de réduire le scope des tickets. Détail dans la migration commune ci-dessous.

---

## #105 — Tri/filtre/groupement dans Réserve

### Constat

`ReserveClient.tsx` reçoit déjà `initialCards` en entier (tout le fetch est fait côté Server Component, aucune pagination) — un tri/filtre/groupement peut être **entièrement client-side**, sans nouvelle requête.

### Fix

- Migration : nouvelle colonne `cards.category` (texte, snapshot du nom de catégorie à la création — voir Notes transverses). Cartes déjà en base : `NULL`.
- `ReserveClient.tsx` : toolbar au-dessus de la grille avec 3 contrôles, état local (`useState`, dérivation via `useMemo`, aucun aller-retour serveur) :
  - **Trier par** : date de création (↑/↓, défaut = ↓ comme aujourd'hui), rareté (ordre `SR < SSR < UR < LR`, réutiliser `VALID_RARITIES` de `lib/gemini.ts` plutôt que redéfinir l'ordre), catégorie (A-Z).
  - **Filtrer** : select des catégories distinctes présentes dans `initialCards` + option explicite "Sans catégorie" (cartes `category === null`) + "Toutes" par défaut.
  - **Grouper par catégorie** (toggle) : quand actif, la grille est scindée en sections avec un header par catégorie (alphabétique, "Sans catégorie" en dernier), le tri choisi s'applique à l'intérieur de chaque section.
- Aucun changement de `app/reserve/page.tsx` (le fetch reste identique) ni de `lib/reserve-actions.ts`.

### Tests

- `ReserveClient.test.tsx` : tri par rareté/date/catégorie change l'ordre affiché ; filtre catégorie réduit la liste + option "Sans catégorie" fonctionne ; groupement affiche des headers de section corrects. Fixtures avec au moins une carte `category: null`.

---

## #106 — Tri/filtre dans Panthéon

### Constat

Même situation qu'en Réserve (`PantheonClient.tsx` reçoit `initialCards` en entier) mais l'issue ne demande pas de groupement, seulement tri/filtre. Le tri "date d'archivage" demandé n'a pas de colonne en base aujourd'hui.

### Fix

- Réutilise `cards.category` (même colonne que #105).
- Migration : nouvelle colonne `cards.archived_at` (timestamptz, nullable). Posée dans `maybeArchiveCard` (`lib/actions.ts`) au moment du passage à `ARCHIVED`, en plus de `status: 'ARCHIVED'`. Cartes déjà archivées avant la migration : `NULL`.
- `PantheonClient.tsx` : toolbar avec 2 contrôles (mêmes conventions que #105, client-side, `useMemo`) :
  - **Trier par** : date d'archivage (clé = `archived_at ?? created_at`, fallback pour l'historique `NULL` — sinon ces cartes tombent arbitrairement en fin de liste sans logique claire), rareté, catégorie (A-Z).
  - **Filtrer** : select catégorie + "Sans catégorie" + "Toutes", même logique que #105.
- Pas de groupement (hors scope de l'issue telle qu'écrite).

### Tests

- `PantheonClient.test.tsx` : mêmes cas que Réserve (tri, filtre) + cas spécifique `archived_at: null` → utilise `created_at` comme repli sans crasher, ordre reste cohérent.
- `app/pantheon/page.test.tsx` (si existant) / vérifier que le `select('*')` remonte bien `archived_at`.

---

## #107 — Bouton "Régénérer toute la carte"

### Constat

Le scope de l'issue (visible seulement si `questsCompleted === 0`) est déjà bien cadré côté produit. Le blocage est uniquement les données manquantes : `origin_title` et les options avancées d'origine n'existent dans aucune colonne.

### Fix

**Migration** (voir Notes transverses) : `cards.origin_title`, `cards.origin_rarity_override`, `cards.origin_duration_hours`, `cards.origin_comment` (toutes nullable). Réutilise `cards.category` de #105 pour la catégorie d'origine — pas de colonne dupliquée.

**`app/api/generate/route.ts`** : l'insert de la carte inclut désormais `category: category.trim()`, `origin_title: title.trim()`, `origin_rarity_override: opts.rarity ?? null`, `origin_duration_hours: opts.durationHours ?? null`, `origin_comment: opts.comment ?? null`.

**Nouveau `lib/card-creation.ts`** : extrait de `route.ts` (lignes ~97-197, aujourd'hui inline) la logique commune generateCard → insert card → insert quests → insert quest_steps → insert materials → `after()` génération images best-effort. Signature :

```ts
export async function createCardRecord(
  supabase: SupabaseClient,
  userId: string,
  title: string,
  category: string,
  element: CardType,
  opts: GenerateOptions,
  modelsOverride?: string[]
): Promise<{ cardId: string; status: 'HAND' | 'DECK' } | { error: string }>
```

`app/api/generate/route.ts` devient un appelant fin (résolution catégorie→élément, garde smoke-test, puis `createCardRecord` + traduction du résultat en `NextResponse`). Comportement inchangé (tout-ou-rien, rollback identique, `after()` identique) — pur refactor d'extraction, pas de changement fonctionnel sur le chemin de création existant.

**Nouvelle Server Action `regenerateCard(cardId)`** dans `lib/actions.ts` (même fichier que `deleteCard`/`regenerateCardImage`) :
1. Garde auth (pattern existant `getUserOrError`).
2. Fetch la carte : `category`, `origin_title`, `origin_rarity_override`, `origin_duration_hours`, `origin_comment`.
3. Garde `origin_title != null` → sinon erreur "Cette carte a été créée avant la fonctionnalité de régénération." (cartes pré-migration).
4. Garde **serveur** (pas seulement UI) : `count` de `quests.is_completed = true` pour cette carte doit être `0` → sinon erreur.
5. Re-résout `category → element` via la table `categories` de l'utilisateur (même requête que `route.ts`) — la catégorie a pu être renommée/désactivée/supprimée depuis la création d'origine → si introuvable/inactive, erreur "Catégorie d'origine introuvable ou désactivée."
6. `delete` la ligne `cards` (cascade FK existante supprime `quests`/`quest_steps`/`materials` automatiquement — rien à faire côté code). Les images déjà uploadées dans le bucket Storage `card-art` ne sont **pas** nettoyées, comme `deleteCard` existant aujourd'hui (orphelins acceptés, pas une régression introduite ici).
7. Reconstruit `opts: GenerateOptions` depuis les colonnes `origin_*` et appelle `createCardRecord(...)`.
8. `revalidatePath('/exposition')` + `revalidatePath('/reserve')` (le nouveau statut HAND/DECK dépend du compte au moment du recount, peut différer de l'ancien).

**`CardInspector.tsx`** : nouveau bouton "Régénérer" (zone retry illustrations, même style que les boutons existants), visible si `questsCompleted === 0 && card.origin_title != null`. Pas de modale de confirmation (convention du projet — `deleteCard` en Réserve n'en a pas). Au clic : `startTransition` → `regenerateCard(card.id)` → succès : `showToast('Carte régénérée')` (import `useToast`, pattern déjà utilisé dans `ReserveClient.tsx`) + `onClose()` immédiat (le `cardId` affiché n'existe plus, l'inspecteur ne peut pas rester ouvert dessus) ; erreur : afficher dans le bloc d'erreur existant (`toggleError`/nouveau state dédié).

### Tests

- `lib/card-creation.test.ts` (nouveau, reprend les cas aujourd'hui dans `route.test.ts` sur l'insert/rollback quêtes/matériaux/steps).
- `app/api/generate/route.test.ts` : adapter pour vérifier l'appel à `createCardRecord` + que `category`/`origin_*` sont bien inclus dans l'insert (mock).
- `lib/actions.test.ts` : `regenerateCard` — succès (0 quête complétée), refus si ≥1 quête complétée, refus si `origin_title` null, refus si catégorie d'origine introuvable/inactive, cascade delete effective.
- `CardInspector.test.tsx` : bouton visible seulement si `questsCompleted === 0 && origin_title` présent ; clic déclenche `regenerateCard` + `onClose`.

---

## #108 — Calibrage des quêtes générées par le LLM

### Constat

Pain point confirmé : **trop de quêtes** générées + **mauvaise calibration de la granularité** par rapport à la complexité réelle du projet. Pas un problème d'architecture — le prompt (`buildPrompt`, `lib/gemini.ts`) laisse la fourchette 3-15 (RG-04b, bornes inchangées) trop ouverte, sans heuristique de calibrage.

### Fix

Retravailler uniquement le paragraphe granularité de `buildPrompt` :
- Remplacer la consigne actuelle ("3 à 15 quêtes... reflète la granularité du projet") par des **paliers explicites** liés à la complexité réelle perçue : projet simple → 3-5 quêtes, modéré → 6-9, complexe/expert → 10-15 — en clarifiant que c'est un guide, pas une règle rigide (RG-04b reste 3-15 dans l'absolu, validé par `validateGeneratedCard`, inchangé).
- Ajouter une consigne **anti-remplissage** explicite : ne pas créer de quête pour une action triviale fusionnable avec la précédente/suivante ; viser le nombre **minimal** de quêtes qui couvre fidèlement le projet plutôt que de maximiser le découpage.
- Ne touche pas aux bornes de `RESPONSE_SCHEMA`/`validateGeneratedCard` (3-15 reste une règle métier actée, RG-04b).

### Validation

Pas de test automatisé qualitatif possible (jugement humain sur le contenu généré, comme documenté dans le critère de fait de l'issue). Process : itérer le texte du prompt, valider via `GEMINI_API_KEY=… npm run check:gemini` sur plusieurs titres/catégories réels, présenter les résultats à l'utilisateur pour validation qualitative avant de merger. `lib/gemini.test.ts` : adapter les assertions de string existantes sur le contenu du prompt (paliers explicites) si elles vérifient le texte exact.

---

## #109 — Transition "évolution" au changement de stade

### Constat

`CardBase.module.css` a déjà un dégradé radial par stade dans `.artZone` (`--card-type-color` à 16%/24%/32% d'intensité, base→nv1→nv2, lignes 161-179) — un changement de stade remplace juste l'image sans transition. Décidé en session : pas un simple crossfade (jugé pas assez "wow") — reprendre ce dégradé existant comme mécanisme de flash d'évolution plutôt que d'introduire un nouveau langage visuel.

### Fix

Dans `CardBase.tsx`/`CardBase.module.css` :
- Garder l'URL d'image résolue précédente dans une ref. Si la nouvelle diffère (changement réel de stade, pas un re-render sans rapport) → déclencher la transition ; sinon rien.
- **Flash d'évolution** : animer l'intensité du dégradé radial existant de `.artZone` au-delà de sa valeur de repos (ex. jusqu'à ~70% de mix vers `--card-type-color`, tirant vers un blanc quasi-plein à son pic) sur un `::before` overlay, un seul cycle (~700-900ms), pas en boucle comme `holoMove`.
- Au pic de luminosité du flash (l'ancienne image est masquée par la surbrillance), basculer laquelle des deux `<img>` empilées est visible (crossfade caché sous le flash) — puis le flash redescend à l'intensité de repos du nouveau stade, révélant la nouvelle image.
- `prefers-reduced-motion: reduce` : swap instantané, aucun flash (cohérent avec les autres animations du fichier).
- Vit dans `CardBase.tsx` (pas seulement l'Inspector) → fonctionne uniformément en Exposition/Réserve/Panthéon (changement réel de progression) et dans l'Inspector (y compris en prévisualisation manuelle via les tabs `viewStage` — comportement jugé sans risque/plutôt agréable). Indépendant du timing `celebrateStage`/`celebrateComplete` (`CardInspector.module.css`) — pas de couplage, deux mécanismes distincts qui peuvent jouer en même temps.

### Tests

Pas de test unitaire sur le rendu visuel de l'animation (convention déjà établie — flip recto/verso, cf. `CLAUDE.md`). Vérifier uniquement que le composant ne casse pas quand `stage` change rapidement plusieurs fois de suite (pas de fuite de timer/état bloqué) et que `prefers-reduced-motion` désactive bien le flash (assertion sur l'absence de la classe d'animation, pattern déjà utilisé pour `holoShimmer`/tilt).

---

## Notes transverses

### Migration commune — `supabase/migrations/20260710000000_p2_batch_fields.sql`

```sql
alter table public.cards
  add column category               text,
  add column archived_at            timestamptz,
  add column origin_title           text,
  add column origin_rarity_override text check (origin_rarity_override in ('SR', 'SSR', 'UR', 'LR')),
  add column origin_duration_hours  numeric,
  add column origin_comment         text;
```

Toutes nullable — aucun backfill possible (donnée jamais captée avant sur les cartes existantes). Pas de changement RLS (déjà scopé via `cards.user_id` existant).

### Ordre d'implémentation

Contrairement au batch P1, il y a une dépendance réelle :
1. Migration commune (bloque #105/#106/#107).
2. #107 en premier parmi les 3 dépendants — introduit `lib/card-creation.ts` (extraction refactor de `route.ts`) et l'écriture des nouvelles colonnes à la création. #105/#106 ne font que **lire** `category`/`archived_at`, aucune dépendance inverse.
3. #105, #106, #108, #109 sont ensuite indépendants entre eux et mergeables dans n'importe quel ordre.

### Documentation à mettre à jour dans le même commit (par section concernée)

- **`CLAUDE.md`** :
  - Structure de dossiers cible : ajouter `lib/card-creation.ts`.
  - Nouvelle entrée piège : `cards.category`/`origin_*`/`archived_at` sont des **snapshots texte à la création**, pas des FK — jamais fiables comme référence temps-réel vers `categories` (une catégorie renommée/supprimée après coup ne met pas à jour l'historique), cohérent avec le principe déjà documenté pour `type`.
  - Entrée sur `regenerateCard` (garde serveur 0 quête complétée + `origin_title` non-null, pas de nettoyage Storage).
- **`SPECS_FONCTIONNELLES.md`** : documenter le nouveau comportement régénération (RG-15 ou description libre, à trancher à l'écriture) ; RG-01/RG-02 inchangées (le recount HAND/DECK après regen suit exactement la même règle qu'à la création).
