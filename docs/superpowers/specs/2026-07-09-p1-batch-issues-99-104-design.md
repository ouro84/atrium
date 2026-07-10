# Batch P1 — interview produit du 2026-07-09 (issues #99-#104)

> Date : 2026-07-09
> Issues : #99, #100, #101, #102, #103, #104 — 6 fixes/features P1 indépendants, remontés en interview produit
> Un seul spec groupé (petits tickets, pas de dépendance entre eux) → chaque section peut être implémentée/mergée indépendamment.

---

## #99 — Bouton "Remiser" pas assez lié à sa carte (mobile)

### Constat

Dans `ExpositionClient.tsx`, le bouton "Remiser" est déjà `min-h-11 w-full` (zone tactile ≥44px, RG déjà respectée) et déjà dans le même `<li className="flex flex-col gap-3">` que sa carte. Le problème n'est pas la zone tactile mais le lien visuel : bordure grise discrète (`border-surface-raised`) + texte `muted`, qui se lit comme un séparateur générique de grille plutôt que comme une action rattachée à cette carte précise.

### Fix

Regrouper carte + bouton dans un conteneur visuel unique :
- Fond légèrement teinté (ou bordure commune) enveloppant `CardBase` + le bouton, à la place du `flex flex-col gap-3` neutre actuel.
- Réduire le `gap` entre carte et bouton (ex. `gap-3` → `gap-2` ou `gap-1.5`) pour renforcer la proximité visuelle.
- Style du bouton plus affirmé : fond `bg-primary/10` + texte `text-primary` au lieu de `border-surface-raised` + `text-muted`.

Pas de changement de comportement (toujours `remiserCardAction`, toujours un `<form>`), uniquement du style/structure JSX dans `ExpositionClient.tsx`.

### Tests

Pas de nouveau comportement fonctionnel à tester. Vérifier que les tests existants sur `ExpositionClient.tsx` (présence du bouton, `aria-label`) ne cassent pas suite au changement de structure JSX.

---

## #100 — Avatar utilisateur dans AppNav

### Constat

`getInitials`/`getAvatarColor` (`lib/profile.ts`) existent déjà et sont utilisés dans `IdentiteClient.tsx` (écran `/profil`) mais absents de `AppNav.tsx`. `app/layout.tsx` fetch déjà `user` (Server Component, `supabase.auth.getUser()`) et ne monte `AppNav` que si connecté — mais ne lui passe aucune prop.

### Fix

- `layout.tsx` : extraire `user.email`, `user.user_metadata.first_name`/`last_name` (même clés que `app/profil/page.tsx:27`), passer en props à `<AppNav firstName={...} lastName={...} email={...} />`.
- `AppNav.tsx` : calculer `initials`/`avatarColor` via `getInitials`/`getAvatarColor` (`lib/profile.ts`), afficher un petit avatar rond (mêmes classes que `IdentiteClient.tsx` mais en plus petit, ex. `h-9 w-9` au lieu de `h-16 w-16`) enveloppé dans un `<Link href="/profil">`.
- Retirer l'entrée `Profil` de `NAV_ITEMS` — l'avatar devient le seul point d'entrée vers `/profil` (desktop : zone haut-droite, à côté de "+ Créer"/Déconnexion ; mobile : dans le drawer, à la place de l'item de liste "Profil").
- `aria-current="page"` conservé sur le lien avatar quand `pathname.startsWith('/profil')` (cohérence avec le style actif des autres liens).

### Tests

`AppNav.test.tsx` : adapter les tests qui vérifient la présence du lien "Profil" pour vérifier à la place la présence du lien avatar (`aria-label` du type `Profil de {initiales}` ou équivalent, `href="/profil"`).

---

## #101 — Nettoyer l'habillage "gelé" en Réserve

### Constat

`CardBase.tsx` affiche un badge `.frozenBadge` (icône + texte "Gelé", overlay coin haut-gauche) et `CardBase.module.css` applique `.cardDeck { border-color: oklch(0.60 0.150 278); }` (bordure violet-bleu) sur les cartes `DECK`. Jugé redondant (le contexte de l'écran Réserve suffit) et visuellement peu convaincant (bordure).

### Fix

- Retirer le bloc `.frozenBadge` (JSX dans `CardBase.tsx` lignes ~154-161, CSS lignes ~236-261).
- Remplacer `.cardDeck` (bordure colorée) par un filtre visuel discret sur toute la carte : `filter: saturate(0.7) brightness(0.95);` (valeurs à ajuster visuellement), `cursor: default` conservé.
- Ne touche pas aux autres états (`ARCHIVED`, stades, shine tiers) — uniquement le style `.cardDeck`.

### Tests

Pas de test unitaire sur l'apparence CSS (déjà la convention du projet — cf. piège flip recto/verso `CardInspector`). Vérifier qu'aucun test n'assert sur la présence du texte "Gelé" (`frozenBadge`) ; si un test existe, le retirer/adapter en conséquence.

---

## #102 — Toast de confirmation transfert Exposition↔Réserve

### Constat

`pickCard`/`pauseCard` (`lib/actions.ts`) ne donnent aucun feedback visuel après succès — la carte disparaît juste de la liste courante (via `revalidatePath`). `ExpositionClient.tsx` est déjà un Client Component ; `app/reserve/page.tsx` est un Server Component pur avec des `<form action={...}>` natifs (pas de JS client).

### Fix

**Nouveau : `components/ui/ToastProvider.tsx`** (Client Component, monté une fois dans `app/layout.tsx` à côté d'`UpdateToast`) :
- Contexte React exposant `useToast()` → `showToast(message: string)`.
- Affiche un toast unique à la fois (remplace le précédent si un nouveau arrive), auto-dismiss après ~3s, style visuel proche d'`UpdateToast.tsx` (`fixed bottom-4 ... role="status"`) mais sans bouton d'action.

**`ExpositionClient.tsx`** : le bouton "Remiser" passe de `<form action={remiserCardAction.bind(...)}>` à un `<button onClick={...}>` qui appelle `remiserCardAction(card.id)` dans un `startTransition`, puis `showToast('Carte remisée en Réserve')` si pas d'erreur.

**`app/reserve/page.tsx` → nouveau `components/card/ReserveClient.tsx`** (miroir d'`ExpositionClient.tsx`) :
- `page.tsx` garde le fetch de données (Server Component) et passe `cards`/`expositionFull` en props à `ReserveClient`.
- `ReserveClient.tsx` gère l'affichage + le bouton "Exposer" en `onClick`/`startTransition` (même pattern que Remiser) → `showToast('Carte exposée en Exposition')` si succès.
- Le bouton "Supprimer" reste un `<form>` natif inchangé (pas de toast demandé par le ticket, YAGNI).
- Les wrappers `exposeCardAction`/`deleteCardAction`, actuellement définis inline dans `page.tsx`, migrent vers `lib/exposition-actions.ts` (ou un fichier dédié `lib/reserve-actions.ts`) pour rester appelables depuis un Client Component (rappel CLAUDE.md : `'use server'` interdit dans un fichier `'use client'`).

### Tests

- `ToastProvider.test.tsx` (nouveau) : `showToast` affiche le message, auto-dismiss après délai (fake timers).
- `ExpositionClient.test.tsx` / `ReserveClient.test.tsx` : clic sur Remiser/Exposer déclenche le toast attendu après résolution de l'action (mock de l'action serveur).

---

## #103 — CardInspector trop petit sur desktop

### Constat

Le drawer (`CardInspector.tsx` ligne 164) est `fixed inset-y-0 right-0 w-full max-w-md` (448px), colonne unique, quel que soit le breakpoint.

### Fix

`max-w-md` → `max-w-md md:max-w-2xl` (896px sur desktop). Colonne unique conservée (pas de restructuration en grid 2 colonnes — risque de régression sur le flip recto/verso et les tests `aria-pressed`/`tablist` existants, hors scope de ce ticket). Ajuster au besoin les tailles de police/paddings internes si le rendu à 896px paraît trop aéré (jugement visuel à la validation).

### Tests

Pas de test unitaire sur la largeur CSS (jsdom n'évalue pas les media queries — convention déjà établie dans le projet). Validation visuelle manuelle desktop + non-régression mobile (vérifier qu'aucune classe `md:` n'a été appliquée par erreur sans le préfixe, cassant le mobile).

---

## #104 — Carte générée s'expose directement si une place est libre

### Constat

`app/api/generate/route.ts:113` insère toujours `status: 'DECK'`, quel que soit le nombre de cartes déjà en `HAND`. `AtelierForm.tsx:61` redirige systématiquement vers `/reserve`. `pickCard` (`lib/actions.ts:25-28`) contient déjà le pattern de comptage à réutiliser : `count` des cartes `status='HAND'` pour l'utilisateur courant, seuil 5 (RG-01).

### Fix

- `app/api/generate/route.ts` : avant l'insert (juste après la résolution de `element`, avant l'appel LLM ou juste avant l'insert — peu importe tant que c'est avant l'insert), compter les cartes `HAND` de l'utilisateur (même requête que `lib/actions.ts:25-28`). `status = count < 5 ? 'HAND' : 'DECK'`.
- Inclure ce `status` choisi dans la réponse JSON (`{ cardId, status }` au lieu de `{ cardId }`).
- `AtelierForm.tsx` : lire `status` dans la réponse, `router.push(status === 'HAND' ? '/exposition' : '/reserve')` au lieu du `router.push('/reserve')` en dur.
- `SPECS_FONCTIONNELLES.md` : mettre à jour RG-01/RG-02 pour refléter ce comportement (une carte générée expose directement si une place `HAND` est libre, sinon part en `DECK` — comportement RG-02 existant inchangé pour le cas plein).

### Tests

- `app/api/generate/route.test.ts` : nouveau cas — moins de 5 cartes `HAND` → insert avec `status: 'HAND'`, réponse `{ status: 'HAND' }` ; 5 cartes `HAND` ou plus → `status: 'DECK'` (comportement actuel), réponse `{ status: 'DECK' }`.
- `app/atelier/lab.test.tsx` (ou équivalent) : redirection vers `/exposition` si réponse `status: 'HAND'`, vers `/reserve` sinon.

---

## Notes transverses

- Les 6 sections sont indépendantes — implémentables et mergeables séparément, dans n'importe quel ordre.
- Aucune migration DB requise pour aucun des 6 tickets.
- #102 est la seule section à introduire un nouveau composant partagé (`ToastProvider`) — les autres sont des modifications ciblées de fichiers existants.
