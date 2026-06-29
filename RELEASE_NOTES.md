# Release Notes — Atrium

> Ce fichier est mis à jour à chaque PR mergée sur `main` et à chaque release GitHub.
> Format : `## [vX.Y.Z] — YYYY-MM-DD` suivi des changements groupés par catégorie.

---

## [v0.1.0] — 2026-06-29 — MVP Initial

**Branch :** `feat/sprint-0-foundations` → `main`
**Commits :** `6a79466..679b932` (13 commits)

### Nouvelles fonctionnalités

- **Écran `/lab`** — Formulaire de création de carte : titre + catégorie → appel Gemini Flash → carte générée en base avec statut `DECK`. Gestion loading / error / redirect `/deck`.
- **Écran `/deck`** — Liste des cartes en attente. Piocher une carte (DECK → HAND, RG-01 : max 5 en Main), supprimer une carte (RG-06 : DECK uniquement). Indicateur "Main pleine" quand 5/5.
- **Écran `/hand`** — Grille des 5 cartes actives. Clic → drawer `CardInspector`. Bouton "Mettre en pause" (HAND → DECK).
- **`CardInspector`** — Drawer slide-over droit. Prévisualisation carte, progression (X/Y quêtes · Z%), liste quêtes avec checkboxes (cocher → évolution → Shiny à 100%), liste matériaux.
- **Écran `/pantheon`** — Galerie lecture seule des cartes terminées (statut `ARCHIVED`, effet Shiny).
- **Navigation globale** — `AppNav` sticky en haut avec liens actifs + bouton "+ Créer".
- **Génération LLM** — `lib/gemini.ts` : client `@google/genai`, mode JSON avec `responseSchema`, 1 retry fixe 2s, validation stricte du schéma avant insertion.
- **Server Actions** — `lib/actions.ts` : `pickCard`, `pauseCard`, `toggleQuest` (auto-archive à 100%), `deleteCard`.
- **Migration Supabase** — Tables `cards`, `quests`, `materials` avec contraintes CHECK et Foreign Keys cascade.

### Règles métier implémentées

- RG-01 : Max 5 cartes en HAND (vérification côté serveur + UI désactivée)
- RG-02 : Pause obligatoire pour libérer un emplacement
- RG-03 : Quêtes gelées en DECK (pas d'interaction sans piocher)
- RG-04 : Stades d'évolution calculés depuis quêtes cochées (0–3=Base, 4–9=Nv1, 10+=Nv2, 100%=Shiny)
- RG-05 : HP = temps estimé × 10 (généré par LLM)
- RG-06 : Suppression DECK uniquement

### Infrastructure

- CI GitHub Actions : `npm ci → test:run → lint → build` sur chaque PR
- Migration SQL appliquée sur Supabase cloud via CLI
- Déploiement Vercel automatique sur merge `main`

### Tests

- 21 tests unitaires (Vitest) : `lib/card-evolution.ts` (11) + `lib/gemini.ts` validateGeneratedCard (10)
- Tests e2e Playwright : Phase 2

---

## À venir — Phase 2

- Playwright e2e : parcours création carte → pioche → quêtes → Panthéon
- Tests d'intégration Server Actions avec Supabase test instance
- Génération d'image via Imagen (Nano Banana)
- Auth multi-compte Supabase
