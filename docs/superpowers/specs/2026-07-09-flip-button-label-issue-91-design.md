# Fix bouton "Retourner" — issue #91

> Date : 2026-07-09
> Issue : #91 — "le bouton retourner dans l'inspecteur qui n'en a pas un (il faut en réalité cliquer sur la carte)"
> PR : seule, indépendante de #97/#98

## Constat

Dans `CardInspector.tsx`, le libellé "Retourner"/"Revenir" (avec icône, lignes ~209-224) est un `<span>` purement visuel, affiché sous la carte. Le vrai élément interactif est le `div` `styles.flipCard` (lignes 180-187) qui porte `role="button"`, `tabIndex`, `onClick`, `onKeyDown`, `aria-pressed`. Cliquer sur le libellé "Retourner" ne fait rien — seul un clic sur la carte elle-même déclenche le flip. Le libellé se comporte comme une affordance de bouton sans en être un.

## Fix

Englober le libellé "Retourner"/"Revenir" à l'intérieur du même élément cliquable que la carte (le `div` `role="button"` `flipCard`, ou son conteneur `flipScene` si le layout l'exige) plutôt que d'en faire un bouton séparé. Un seul point de vérité pour le clic/clavier, zone de clic agrandie (carte + libellé). `aria-label="Retourner la carte"` reste porté par l'élément interactif unique.

Pas de nouveau state, pas de nouvel élément interactif — uniquement un déplacement du libellé dans le DOM existant.

## Tests

`CardInspector.test.tsx` : ajouter un cas — clic sur le libellé "Retourner" (et non sur la carte) doit togglear `aria-pressed` sur l'élément `role="button"`, comme le clic sur la carte.
