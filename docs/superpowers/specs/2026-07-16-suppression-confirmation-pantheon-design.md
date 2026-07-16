# Confirmation de suppression + suppression depuis le Panthéon

> 2026-07-16 — retour utilisateur : le bouton Supprimer est trop direct (misclic punitif), et il manque en Panthéon pour nettoyer de vieilles cartes de test.

## État actuel (investigation)

- Le seul bouton "Supprimer" de cartes existant est dans `ReserveClient.tsx` (grille, un bouton par carte) → `deleteCardAction` (`lib/reserve-actions.ts`, wrapper `'use server'` void) → `deleteCard` (`lib/actions.ts:224-246`). Un clic suffit, aucune confirmation, aucun affichage d'erreur en cas d'échec (seulement `console.error`).
- `deleteCard` filtre en dur `.eq('status', 'DECK')` — **RG-06** (`SPECS_FONCTIONNELLES.md:67`) interdit explicitement la suppression d'une carte `HAND` ou `ARCHIVED`, en présentant ça comme une protection anti-misclic qui "rend le Panthéon immuable".
- Aucun composant Dialog/Modal n'existe dans `components/ui/` — à construire.
- `PantheonClient.tsx` ouvre déjà `CardInspector` en lecture seule (`readOnly = true` car `status === 'ARCHIVED'`) au clic sur une carte de la grille (contrairement à `ReserveClient`, qui n'ouvre pas d'inspecteur — le bouton Supprimer y vit directement dans la grille).

## Décisions validées avec l'utilisateur

1. **RG-06 assoupli** : la suppression est désormais autorisée depuis `DECK` **et** `ARCHIVED` (toujours interdite pour `HAND` — carte active protégée par RG-02/RG-03, aucun changement là-dessus).
2. **Confirmation** : nouveau composant modal réutilisable `components/ui/ConfirmDialog.tsx`, pas un `window.confirm` natif.

## Architecture

### `ConfirmDialog` (nouveau, `components/ui/`)
Modal générique, pas spécifique aux cartes — réutilisable plus tard (ex. suppression de catégorie dans `ReferentielsClient.tsx`, qui a le même problème mais n'est pas dans le périmètre de cette demande).

Props : `open: boolean`, `title: string`, `description: string`, `confirmLabel: string`, `onConfirm: () => void`, `onCancel: () => void`.
Comportement : `role="alertdialog"`, `aria-modal="true"`, focus posé sur le bouton par défaut ("Annuler") à l'ouverture, `Escape` → `onCancel`, focus piégé dans la modale tant qu'elle est ouverte, clic sur le fond → `onCancel`. Bouton de confirmation stylé danger (cohérent avec le style déjà `hover:text-danger` du bouton Supprimer existant).

### `ReserveClient.tsx`
`handleDelete` n'appelle plus `deleteCardAction` directement au clic : le clic sur "Supprimer" ouvre `ConfirmDialog` (state local `confirmingId`) ; la confirmation déclenche l'appel existant. Ajout d'un `showToast` d'erreur si `deleteCardAction` échoue (actuellement silencieux côté UI — gap constaté pendant l'investigation, corrigé au passage puisqu'on touche ce code).

### `CardInspector.tsx`
Nouveau bouton "Supprimer" dans la zone d'actions (à côté de "Régénérer toute la carte"), visible uniquement si `card.status === 'ARCHIVED'` (pas `readOnly` généralement, qui est aussi vrai pour une carte `HAND` à 100% avant archivage — condition explicite sur le statut). Même `ConfirmDialog`, même pattern de confirmation. À la confirmation : appelle l'action de suppression, pas de fermeture manuelle de l'inspecteur — `selected` dans `PantheonClient` est déjà dérivé de `initialCards` (pattern issue #110/#84), donc l'inspecteur se ferme naturellement une fois la carte disparue de la liste après `revalidatePath`.

### Action serveur partagée
`deleteCardAction` déplacé de `lib/reserve-actions.ts` vers un fichier neutre `lib/card-actions.ts` (le nom "reserve-actions" n'a plus de sens une fois l'action utilisable depuis le Panthéon aussi) — wrapper inchangé, seul l'emplacement change. `exposeCardAction` (Réserve uniquement, sans lien avec ce sujet) reste dans `lib/reserve-actions.ts`.

### `lib/actions.ts` — `deleteCard`
`.eq('status', 'DECK')` → `.in('status', ['DECK', 'ARCHIVED'])`. Commentaire `// RG-06 : suppression DECK uniquement` mis à jour en conséquence.

## Documentation à mettre à jour dans le même commit (règle CLAUDE.md)

- `SPECS_FONCTIONNELLES.md:67` (RG-06) : reformuler — suppression autorisée depuis Réserve et Panthéon, toujours interdite en Exposition.
- `CLAUDE.md` racine, section "Règles métier critiques" (RG-06 en résumé).
- `lib/CLAUDE.md` : la note existante sur le Panthéon "immuable" concerne le stade/statut affiché (ne pas réintroduire un 4e stade), pas la suppression — clarifier que ces deux notions sont désormais distinctes pour éviter toute confusion future.

## Tests

- `lib/actions.test.ts` (describe "deleteCard — RG-06") : ajouter un cas `ARCHIVED` → succès, garder le cas `HAND` → échec inchangé, adapter le libellé du describe.
- `e2e/card-lifecycle.spec.ts:73-74` : le test actuel vérifie l'absence de bouton Supprimer en Exposition (`HAND`) — inchangé, toujours vrai. Ajouter (ou étendre un spec Panthéon existant) un scénario Panthéon : bouton Supprimer visible dans l'inspecteur, confirmation requise, suppression effective après confirmation.
- Nouveau test `components/ui/ConfirmDialog.test.tsx` : ouverture/fermeture, `Escape`, clic fond, focus initial.
- `ReserveClient.test.tsx` / nouveau test `CardInspector.test.tsx` : le clic seul sur "Supprimer" n'appelle plus l'action tant que la confirmation n'est pas donnée.

## Hors périmètre

- `ReferentielsClient.tsx` (suppression de catégorie) a le même gap (aucune confirmation) mais n'est pas retouchée ici — notée comme bénéficiaire future possible de `ConfirmDialog`.
- Pas de mécanisme d'annulation/undo après suppression (RG-06 reste : suppression définitive, pas de corbeille).
