# Feature — Réserve en chemises par catégorie

> Cabinet des feuilles, PR 2 — issues [#191](https://github.com/ouro84/atrium/issues/191) (chemises) et [#192](https://github.com/ouro84/atrium/issues/192) (fiche en lecture seule, livrée par la PR 0c). Règles : **RG-01**, **RG-02**, **RG-03**, **RG-06** (`SPECS_FONCTIONNELLES.md`). Conception : `docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md`.

## Problème résolu

La Réserve était une grille de cartes à boutons : impossible de reconnaître un projet sans ouvrir la carte, « Exposer » et « Supprimer » noyés dans la grille, trois contrôles de filtre sur deux rangées sur téléphone. La salle devient une **table de consultation** : une chemise de papier fort par catégorie, chaque carte reposant à plat dans sa pochette de papier cristal, avec le nom du projet, l'avancement et les stades lisibles d'un coup d'œil.

## Parcours utilisateur

1. **Consulter.** `/reserve` montre une chemise par catégorie, de la plus garnie à la moins garnie (« Sans catégorie » toujours en dernier). Sous 1024 px, chaque chemise est une rangée de pochettes qu'on feuillette du doigt (la carte suivante dépasse) ; dès 1024 px, les chemises se rangent côte à côte et leurs pochettes passent à la ligne.
2. **Lire une pochette** sans ouvrir la fiche : la carte (vrai recto, gelé), le nom du projet (si différent du nom de la carte, deux lignes au plus), une barre d'avancement à la couleur du type, « 3 quêtes sur 12 », la bande de stades (Base toujours, Nv. 1 et Nv. 2 seulement si le total de quêtes permet de les atteindre ; le stade actuel est souligné, les autres sont « atteint » ou « à N » avec un cadenas).
3. **Filtrer.** Une seule rangée au-dessus des chemises, sur téléphone aussi : les catégories sont les onglets d'un classeur (« Toutes », puis les catégories par ordre alphabétique, puis « Sans catégorie » s'il en existe), le tri est un bouton à droite. Si la dernière carte de la catégorie filtrée quitte la Réserve (exposée, supprimée), la salle revient sur « Toutes ».
4. **Trier.** Trois tris, dans chaque chemise : « Récent d’abord » (défaut), « Ancien d’abord », « Rareté (SR d’abord) ».
5. **Ouvrir.** Un clic sur la pochette ouvre la fiche en lecture seule (bouton « Consulter {nom} »). La carte `DECK` ne réagit jamais au clic elle-même (RG-03).
6. **Exposer / Supprimer** : dans la fiche (PR 0c) : « Exposer » (principal), menu « Actions de la carte » → « Supprimer… » → confirmation. Quand la carte quitte la Réserve, la fiche se ferme et le focus passe à la pochette qui prend sa place (à défaut, au lien de l'état vide).

## Textes

| Cas | Texte |
|---|---|
| Surtitre de la salle | « 3 cartes » / « 1 carte » |
| Phrase d'en-tête | Les cartes remisées reposent à plat, par catégorie. Ouvre une fiche pour la relire ou l’exposer. |
| Exposition pleine (un seul message) | Exposition pleine — libère une place. · lien « Voir l’Exposition » |
| Avancement | Aucune quête · 1 quête sur 4 · 3 quêtes sur 12 |
| Stades | Base · Nv. 1 · Nv. 2 ; « atteint » · « actuel » · « à 4 » · « à 10 » |
| Tri | Récent d’abord · Ancien d’abord · Rareté (SR d’abord) ; bouton « Trier par : {tri} », menu « Ordre de tri » |
| Filtre | Groupe « Filtres », sélecteur « Filtrer par catégorie » |
| Ouvrir une pochette | « Consulter {nom} » (bouton vide, nom fixé par 0c) |
| Vide | Ta réserve est vide. — Les cartes que tu remises depuis l’Exposition viendront s’y ranger, par catégorie. · lien « Invoque une carte » vers `/atelier` |
| Chargement | « Chargement de la Réserve… » (lecteurs d'écran), deux chemises squelettes |
| Erreur | La Réserve n’a pas pu s’ouvrir — Les chemises ne se sont pas chargées. Vérifie ta connexion, puis réessaie. · « Réessayer » |

## États

- **Nominal :** chemises, filtres, pochettes.
- **Vide :** une chemise vide, texte et lien vers l'Atelier.
- **Exposition pleine :** un seul message au-dessus des filtres, quel que soit le filtre ; la raison détaillée (« 5 sur 5 ») et le bouton « Exposer · complet » sont dans la fiche.
- **Filtres sur téléphone :** une seule rangée (onglets qui défilent avec un fondu à droite, tri à l'extrémité, icône seule).
- **Chargement / erreur :** `loading.tsx` et `error.tsx` de la salle (`ReserveSkeleton`, `ReserveError`).
- **Cas limites :** projet sans quête (« Aucune quête », barre à 0 %, Base seule) ; projet très long (deux lignes, aucun scroll horizontal jusqu'à 320 px) ; catégorie blanche (= « Sans catégorie ») ; catégorie nommée « Sans catégorie » (clé distincte).

## Air (idle)

Zone d'air `RESERVE_AIR` : le soleil du tilleul (bureau de jour, deux tirages qui se relaient en opacité, dans la bande de mur à droite de l'en-tête), la lampe et la poussière de nuit. **Aucune zone sur téléphone de jour** (spec §8.3), aucune sur un recto, un onglet ou le surtitre ; au plus 3 couches animées sur téléphone, 6 sur bureau. Pause hors onglet et mouvement réduit gérés par `Air`.

## Critères d'acceptation

- #191 : une chemise par catégorie, onglet qui porte la catégorie ; carte ≥ 190 px de large sur téléphone (220 px réels) ; une seule rangée de filtres avant la première carte à 375 px ; un seul message d'Exposition pleine ; ni « Exposer » ni « Supprimer » dans la grille ; plus de « Grouper par catégorie ».
- #192 (PR 0c) : la fiche s'ouvre en lecture seule depuis la pochette, toutes les coches désactivées (RG-03) ; « Exposer · complet » indisponible avec sa raison quand l'Exposition est pleine ; suppression par le menu de la fiche, après confirmation.
- Tests : `lib/reserve.test.ts`, `components/salle/reserve/*.test.*`, `components/card/ReserveClient.test.tsx`, `e2e/reserve.spec.ts`, `e2e/responsive.spec.ts`, `e2e/touch-targets.spec.ts`, `e2e/card-lifecycle.spec.ts`.
