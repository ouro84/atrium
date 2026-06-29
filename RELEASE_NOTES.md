# Release Notes — Atrium

> Mis à jour à chaque PR mergée sur `main` et à chaque release GitHub.
> Format : `## [Unreleased]` pour le travail en cours, `## [vX.Y.Z] — YYYY-MM-DD` après tag GitHub.

---

## [Unreleased]

**Branch :** `feat/sprint-0-foundations` — PR #18

### Nouvelles fonctionnalités

- **`/lab`** — Formulaire création carte : titre + catégorie → Gemini Flash → carte en base (`DECK`). États loading / error / redirect `/deck`.
- **`/deck`** — Liste cartes en attente. Pioche (DECK → HAND, RG-01), suppression (RG-06). Indicateur "Main pleine".
- **`/hand`** — Grille 5 cartes actives. Clic → `CardInspector` drawer. Bouton "Mettre en pause" (HAND → DECK).
- **`CardInspector`** — Drawer slide-over droit : prévisualisation carte, progression (X/Y quêtes · Z%), quêtes cochables avec évolution en direct, matériaux.
- **`/pantheon`** — Galerie lecture seule des cartes terminées (statut `ARCHIVED`, effet Shiny).
- **Navigation globale** — `AppNav` sticky avec liens actifs + bouton "+ Créer".
- **Génération LLM** — `lib/gemini.ts` : client `@google/genai`, JSON mode avec `responseSchema`, 1 retry fixe 2s, validation stricte avant insertion.
- **Server Actions** — `lib/actions.ts` : `pickCard`, `pauseCard`, `toggleQuest` (auto-archive à 100%), `deleteCard`.
- **Migration Supabase** — Tables `cards`, `quests`, `materials` avec contraintes CHECK et FK cascade.

### Règles métier implémentées

- RG-01 : Max 5 cartes en HAND (serveur + UI)
- RG-02 : Pause obligatoire pour libérer un emplacement
- RG-03 : Quêtes gelées en DECK
- RG-04 : Stades calculés depuis quêtes cochées absolues (0–3=Base, 4–9=Nv1, 10+=Nv2, 100%=Shiny)
- RG-05 : HP = temps estimé × 10 (généré LLM)
- RG-06 : Suppression DECK uniquement

### Infrastructure

- CI GitHub Actions : `test:run → lint → build` sur chaque PR
- Migration SQL appliquée sur Supabase cloud via CLI
- 21 tests unitaires Vitest : `lib/card-evolution.ts` (11) + `lib/gemini.ts` validateGeneratedCard (10)

---

## À venir — Phase 2

- Tests e2e Playwright : parcours création → pioche → quêtes → Panthéon
- Tests d'intégration Server Actions (Supabase test instance)
- Génération d'image via Imagen (Nano Banana)
- Auth multi-compte Supabase
