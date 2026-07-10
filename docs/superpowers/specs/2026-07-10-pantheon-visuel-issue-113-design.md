# Mise en valeur visuelle globale du Panthéon (issue #113)

> Date : 2026-07-10
> Issue GitHub : [#113](https://github.com/ouro84/atrium/issues/113) — « mise en valeur visuelle globale du Panthéon »

## Contexte / problème

`app/pantheon/page.tsx` (Server Component) fetch les cartes `ARCHIVED` + `quests`/`quest_steps`/`materials`, délègue à `PantheonClient.tsx`. État actuel de `PantheonClient.tsx` :

- Header simple : titre "Panthéon" + compteur "{n} carte(s) terminée(s)".
- Tri existant (`SortKey`) : `archived_desc | archived_asc | rarity | category`, via un `<select>`.
- Filtre existant : par catégorie, via un second `<select>`.
- Grille : `<ul role="list">` responsive (2 à 6 colonnes selon breakpoint), chaque carte via `<CardBase>`, clic ouvre `CardInspector`.
- Pas de section/regroupement visuel, pas de thème/habillage au-delà du rendu individuel des cartes.

Constat produit (interview 2026-07-09) : le Panthéon manque de mise en valeur globale, pas assez de sentiment d'accomplissement à l'échelle de l'écran, au-delà du rendu de chaque carte individuelle.

**Dépendances** : ce travail s'appuie sur les stats calculées par l'issue #112 (`lib/stats.ts` → `computeCardStats`) pour le bandeau du header hero, et bénéficie des effets holo renforcés de l'issue #111 pour les cartes UR/LR affichées dans la grille (aucune dépendance de code stricte — la grille continue de fonctionner avec les classes holo actuelles si #111 n'est pas encore livrée).

## Comportement cible

### Header hero

Remplace le header actuel (titre + compteur) par un bandeau plus large en haut de page :
- Titre "Panthéon".
- Bandeau stats compact (issue #112) : total de cartes archivées + compte par rareté (badges SR/SSR/UR/LR).
- Un motif/illustration thématique en fond du bandeau (pas de la grille elle-même — voir section suivante), cohérent avec le vocabulaire "temple/musée" du produit (issue #34).

Si les stats ne sont pas encore disponibles (#112 non livrée au moment de l'implémentation de #113), le header hero peut se limiter au total de cartes (donnée déjà présente dans `PantheonClient` aujourd'hui) — la section stats vient enrichir le header dès qu'elle existe, sans bloquer ce travail.

### Sections groupées par rareté

- **Comportement par défaut** (tri = `archived_desc`/`archived_asc`/`category`) : grille plate actuelle, inchangée.
- **Quand le tri sélectionné est "Rareté"** (`sortKey === 'rarity'`) : la grille est remplacée par des sections empilées, une par rareté possédée, dans l'ordre décroissant de prestige **LR → UR → SSR → SR** (les cartes les plus prestigieuses en premier), chacune avec un en-tête ("Légendaires (LR)", "Ultra Rares (UR)", "Super Rares Spéciales (SSR)", "Super Rares (SR)") et sa propre sous-grille de cartes.
- **Rareté sans aucune carte** : la section correspondante est **masquée** entièrement (pas d'état vide affiché) — évite le bruit visuel pour un utilisateur qui n'a par exemple aucune carte LR.
- Le filtre par catégorie existant continue de s'appliquer **avant** le sectionnement (les sections ne contiennent que les cartes qui passent le filtre catégorie courant).

### Thème visuel global

Fond/texture subtil (dégradé sombre ou texture légère évoquant un musée/temple) derrière la grille et le header hero, appliqué au niveau du conteneur de page (`app/pantheon/page.tsx` layout ou `PantheonClient.tsx` wrapper) — reste discret pour ne pas nuire à la lisibilité des cartes et rester cohérent avec le style sobre actuel de l'app (Tailwind v4, tokens `--color-*` existants dans `app/globals.css`).

### Contraintes héritées (non-négociables, déjà actées CLAUDE.md)

- Pas de 4e stade ni de forçage de stade pour représenter la complétion — le sectionnement se fait par **rareté**, jamais par stade. `getStage()` continue de calculer le vrai stade de chaque carte archivée normalement.
- Le statut `ARCHIVED` reste le seul signal de complétion, inchangé.

## Composants touchés

| Fichier | Changement |
|---|---|
| `app/pantheon/page.tsx` | Ajoute le fetch nécessaire aux stats du bandeau (si #112 livrée : réutilise `computeCardStats` ; sinon, calcule un simple total en attendant). Passe le résultat à `PantheonClient`. |
| `components/card/PantheonClient.tsx` | Header hero (nouveau markup + styles), logique de sectionnement conditionnelle (`sortKey === 'rarity'` → regroupement, sinon grille plate actuelle), masquage des sections vides. Le `<select>` de tri et le `<select>` de filtre catégorie restent inchangés dans leur fonctionnement, seul le rendu de la grille en dessous change de forme selon `sortKey`. |
| `components/card/PantheonClient.module.css` (nouveau, ou classes ajoutées à un CSS existant) | Styles du header hero, du fond thématique, des en-têtes de section par rareté. |
| `lib/card-evolution.ts` | Aucun changement. |

## Tests

- `PantheonClient.test.tsx` : tri "Rareté" sélectionné → rendu en sections avec en-têtes, une section par rareté possédée dans l'ordre attendu ; rareté absente de la collection → section correspondante absente du DOM ; tri autre que "Rareté" → grille plate identique au comportement actuel (non-régression) ; filtre catégorie appliqué avant sectionnement (une carte filtrée n'apparaît dans aucune section) ; header hero affiche bien le total + répartition rareté passés en prop.
- Visuel/manuel : validation subjective utilisateur (critère de fait de l'issue explicitement "validation visuelle/subjective").

## Hors périmètre

- Le calcul des stats lui-même (`computeCardStats`, répartition, temps investi) est traité par l'issue #112 — ce travail ne fait que consommer ces données pour l'affichage du bandeau.
- Le renforcement des effets holo/holo-supreme des cartes individuelles est traité par l'issue #111 — cette issue ne touche que la mise en page/l'habillage global de l'écran, pas le rendu de `CardBase` lui-même.
- Pas de pagination ni de virtualisation de la grille (hors périmètre, non demandé par le critère de fait).
- Pas de recherche texte.
