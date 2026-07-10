# Stats globales — Panthéon + Profil (issue #112)

> Date : 2026-07-10
> Issue GitHub : [#112](https://github.com/ouro84/atrium/issues/112) — « stats globales (Panthéon + Profil) »

## Contexte / problème

Aucune vue d'ensemble chiffrée de l'activité utilisateur n'existe aujourd'hui. Données disponibles en base (`cards`, pas de migration nécessaire) :

- `status` (`HAND`/`DECK`/`ARCHIVED`), `rarity` (`SR`/`SSR`/`UR`/`LR`), `hp` (integer), `created_at` (timestamptz, toujours renseigné), `archived_at` (timestamptz, **nullable** — peut être `null` sur des cartes archivées anciennes, avant la migration `20260710000000_p2_batch_fields.sql`).
- `category` : **texte snapshot** pris à la création (`origin_*` et `category` ne sont pas des FK vers `public.categories` — une carte garde le nom de catégorie tel qu'il était au moment de sa création, même si l'utilisateur renomme/supprime la catégorie ensuite).

`quests`/`quest_steps` n'ont **aucun timestamp** (`created_at`/`completed_at` inexistants) — aucune notion d'activité "au jour le jour" n'est calculable sans migration.

Constat produit (interview 2026-07-09, fusion de deux points distincts Panthéon et Profil) : besoin d'un récapitulatif chiffré (cartes créées/archivées, répartition rareté/catégorie, temps investi) visible sans calcul manuel.

## Comportement cible

### Répartition entre les deux écrans

- **Panthéon** : bandeau compact dans le header hero (voir issue #113, liée) — total de cartes archivées + compte par rareté (SR/SSR/UR/LR), sous forme de badges/chiffres courts.
- **Profil** : nouvelle section stats détaillée, avec **onglets** pour choisir la vue (l'utilisateur ne voit pas tout en même temps) :
  - Onglet "Chiffres" : liste/cartes de stats brutes — total cartes créées (toutes) / archivées, temps total investi, répartition rareté (compte + %), répartition catégorie (compte + %, regroupé par valeur texte de `category`, avec un bucket "Sans catégorie" si `null`).
  - Onglet "Graphique" : visualisation SVG maison (pas de lib de charting externe — cohérent avec l'absence de dépendance de ce type dans le projet) de la répartition rareté et/ou catégorie, ex. barres ou donut simple.

### Périmètre du calcul "temps total investi"

`temps_total = somme(hp) / 10` (heures), calculée **uniquement sur les cartes `status = 'ARCHIVED'`** — cohérent avec RG-05 (10 HP = 1h) et avec l'idée d'un temps réellement "investi" = travail terminé, pas engagé.

### Streak — hors périmètre

L'issue évoque "éventuellement une notion de streak", mais aucune donnée d'activité quotidienne n'existe (`quests`/`quest_steps` sans timestamp ; `cards.archived_at` seul ne capturerait qu'un streak fragile et non représentatif du jeu réel — cocher une quête sans compléter une carte ce jour-là casserait le streak à tort). Décision : **le streak est retiré du périmètre de cette issue**. Une notion de streak fidèle nécessiterait une migration (`completed_at` sur `quests`/`quest_steps`) qui est un chantier distinct, pas couvert ici.

## Calculs exacts

Toutes les requêtes sont scopées `user_id = auth.uid()` (RLS existante, pas de changement de policy nécessaire — lecture seule).

- **Total créées** : `count(*)` sur `cards` (tous statuts).
- **Total archivées** : `count(*) where status = 'ARCHIVED'`.
- **Répartition rareté** (Profil) : `count(*) where status = 'ARCHIVED' group by rarity` — même périmètre que le bandeau Panthéon (qui ne compte que les archivées), cohérence entre les deux affichages.
- **Répartition catégorie** : `count(*) where status = 'ARCHIVED' group by category` (texte brut, `null` regroupé sous "Sans catégorie") — même périmètre "archivées" que la rareté et le temps investi, pour que les trois répartitions du même onglet racontent la même population de cartes.
- **Temps total investi** : `sum(hp) where status = 'ARCHIVED'` / 10, arrondi à l'heure ou affiché avec 1 décimale.

## Composants touchés

| Fichier | Changement |
|---|---|
| `lib/stats.ts` (nouveau) | Fonctions pures de calcul à partir d'un tableau de cartes déjà fetché (`computeCardStats(cards): { total, archived, byRarity, byCategory, totalHours }`) — testable sans Supabase, sur le modèle de `lib/card-evolution.ts`. |
| `app/profil/page.tsx` | Fetch `cards` (colonnes nécessaires : `status`, `rarity`, `hp`, `category`, `archived_at`) en plus de l'existant, passe le résultat de `computeCardStats` à un nouveau composant client. |
| `components/profil/StatsClient.tsx` (nouveau) | Tabs "Chiffres" / "Graphique" (état local `activeTab`), rendu des deux vues à partir des stats déjà calculées côté serveur (pas de recalcul client). |
| `components/profil/StatsChart.tsx` (nouveau, optionnel selon découpage) | SVG maison (barres ou donut) pour la répartition rareté/catégorie — pas de dépendance externe. |
| `app/pantheon/page.tsx` | Fetch déjà présent des cartes ARCHIVED — réutilise `computeCardStats` (ou un sous-ensemble : total + `byRarity`) pour alimenter le bandeau du header hero (issue #113). |
| `components/card/PantheonClient.tsx` | Reçoit les stats calculées en prop, les affiche dans le header hero (voir issue #113 pour la mise en page). |

## Tests

- `lib/stats.test.ts` (nouveau) : `computeCardStats` sur des jeux de cartes variés — total toutes/archivées correct, répartition rareté correcte, répartition catégorie avec bucket "Sans catégorie" pour `category: null`, temps total = 0 si aucune carte archivée, arrondi correct.
- `StatsClient.test.tsx` : bascule entre les deux onglets sans perte de données, un seul onglet visible à la fois.
- `app/profil/page.test.tsx` (si existant, sinon nouveau) : le fetch supplémentaire est bien scopé (mock Supabase), les stats sont passées correctement au composant client.

## Hors périmètre

- Streak (voir ci-dessus) — nécessiterait une migration, chantier séparé.
- Toute modification du schéma DB (aucune migration dans cette issue — uniquement des `SELECT`).
- La mise en page du header hero du Panthéon elle-même (structure, thème visuel) est traitée par l'issue #113 — ici on ne fournit que les données chiffrées à y afficher.
- Pas de lib de charting externe (Recharts, Chart.js, etc.) — SVG fait main uniquement.
