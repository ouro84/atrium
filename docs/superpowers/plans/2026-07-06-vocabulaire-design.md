# Design — Vocabulaire & tone of voice (issue #34)

> Statut : validé par l'utilisateur (conversation du 2026-07-06)

## Contexte

Issue #34 (`chore: changer/uniformiser le vocabulaire`) — corps vide sur GitHub, périmètre clarifié par échange direct avec l'utilisateur. Motivation : lassitude du vocabulaire "jeu de cartes" trop générique (Main/Deck) qui ne s'accorde pas avec les deux noms déjà en place, **Atrium** et **Panthéon**, tous deux d'inspiration temple romain / musée.

## Tone of voice

Sobre, un rien solennel, inspiration temple romain **et** musée (salle de réserve, atelier de restauration). Pas de jargon gaming enfantin, pas de emoji dans les libellés. Garder ce qui fonctionne déjà tel quel (`Atrium`, `Panthéon`, "Invoque une carte").

## Table de correspondance (validée)

| Concept | Terme actuel | Nouveau terme |
|---|---|---|
| Écran cartes actives (max 5, statut `HAND`) | Main | **Exposition** |
| Écran idées en attente (statut `DECK`, gelé) | Deck | **Réserve** |
| Écran de création (appel LLM) | Laboratoire | **Atelier** |
| Écran terminé (statut `ARCHIVED`, 100%) | Panthéon | *inchangé* |
| Action `DECK → HAND` | "Piocher" | **"Exposer"** |
| Action `HAND → DECK` | "Mettre en pause" | **"Remiser"** |

**Explicitement inchangés** (demande utilisateur) : "Supprimer", "Matériel", "Quêtes", stades d'évolution "Base"/"Niveau 1"/"Niveau 2"/"Shiny", rareté (SR/SSR/UR/LR), types (METAL/EARTH/PLANT...).

## Périmètre

### Ce qui change

- **Routes** : `/hand` → `/exposition`, `/deck` → `/reserve`, `/lab` → `/atelier`. `/pantheon` inchangé.
- **Dossiers/fichiers** en cascade avec les routes :
  - `app/hand/` → `app/exposition/`
  - `app/deck/` → `app/reserve/`
  - `app/lab/` → `app/atelier/`
  - `components/card/HandClient.tsx` → `ExpositionClient.tsx` (+ test associé)
  - `lib/hand-actions.ts` → `lib/exposition-actions.ts` (+ test associé)
- **Libellés UI** : `AppNav` (nav principale), titres `<h1>` des écrans, messages d'état (ex. "Main pleine — impossible de piocher" → "Exposition pleine — impossible d'exposer"), `aria-label` associés aux boutons d'action ("Piocher X" → "Exposer X", "Mettre X en pause" → "Remiser X").
- **Redirections codées en dur** référençant `/hand` comme cible par défaut : racine `app/page.tsx`, fallback anti-open-redirect de `app/auth/confirm/route.ts` (actuellement `/hand`), lien post-login.
- **Tests** touchés par les renommages de routes/fichiers/libellés : `lib/hand-actions.test.ts`, `components/card/HandClient.test.tsx`, `lib/auth-guard.test.ts` (si assertions sur chemins), `app/lab/lab.test.tsx`, e2e (`core-loop.spec.ts`, `card-lifecycle.spec.ts`, `isolation.spec.ts`, `auth.spec.ts`, `auth.setup.ts`, `quest-steps.spec.ts`, `smoke.spec.ts`) — au minimum mise à jour des chemins visités et des textes de bouton attendus.
- **CLAUDE.md** : section "Structure de dossiers cible" (chemins renommés), et toute mention de "Main"/"Deck"/"Laboratoire"/"Piocher"/"pause" dans les pièges documentés (ex. piège reset-password mentionne `/hand` comme fallback).

### Ce qui NE change PAS (explicitement exclu)

- **Statuts DB** : `cards.status` reste `'HAND'`, `'DECK'`, `'ARCHIVED'` — aucune migration SQL, RLS inchangée.
- **Noms de fonctions serveur historiques** dans `lib/actions.ts` : `pickCard`, `pauseCard`, `toggleQuest`, `toggleQuestStep`, `deleteCard` restent tels quels. Ces noms sont documentés 1:1 avec RG-01/RG-02/RG-03/RG-06/RG-07 dans `SPECS_FONCTIONNELLES.md` et `CLAUDE.md` ; les renommer casserait la traçabilité doc↔code sans bénéfice visible pour l'utilisateur (invisibles en UI). `lib/exposition-actions.ts` (ex-`hand-actions.ts`) continue d'appeler `pauseCard` en interne, seul le wrapper exporté et son fichier changent de nom.
- **Clés du `RESPONSE_SCHEMA` Gemini** (`quests`, `materials`, `name_base`, etc.) : contrat API/DB, pas du vocabulaire produit affiché.
- **"Supprimer" / "Matériel" / "Quêtes" / "Base" / "Niveau 1" / "Niveau 2" / "Shiny"** : conservés tels quels (demande explicite).
- Texte "Invoque une carte" (`app/deck/page.tsx`, futur `app/reserve/page.tsx`) : hors périmètre de la plainte initiale, laissé inchangé.

## Risques / points d'attention pour le plan d'implémentation

- Renommage de route = surface large (26 fichiers référencent `/hand`, `/deck` ou `/lab` d'après grep, code + tests + e2e). Prévoir une passe de vérification exhaustive plutôt qu'un remplacement partiel.
- Le renommage de fichiers (`HandClient.tsx`, `hand-actions.ts`) doit être fait par vrai rename (`git mv` ou équivalent) pour préserver l'historique git, pas copier-coller + suppression.
- Le fallback anti-open-redirect de `app/auth/confirm/route.ts` (piège documenté dans CLAUDE.md) doit être mis à jour vers `/exposition` — ne pas oublier, sinon régression silencieuse du flow reset password.
- CI/Playwright : les specs e2e naviguent probablement vers des URLs en dur (`page.goto('/hand')` etc.) — à auditer systématiquement, pas seulement les fichiers listés par ce grep ciblé.
