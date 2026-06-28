# 📑 Plan de Cadrage — Projet Atrium

> **Règle absolue :** Aucune ligne de code ne doit être écrite tant que ce document n'est pas intégralement complété, débattu et validé. Le produit n'arrive qu'à la toute fin.

---

## 🧭 Tableau de Bord de Progression

- [x] **Phase 0 : L'Idéation & L'Univers**
- [x] **Phase 1 : La Conception Produit (Product Management)**
- [x] **Phase 2 : L'Architecture & La Stack Technique**
- [ ] **Phase 3 : L'Infrastructure & La Phase 0 Technique**

---

## 🪵 Phase 0 : L'Idéation & L'Univers

### 🟩 0.A — Cadrage fonctionnel & "Core Loop"

- [x] **0.A.1 — La Boucle d'Engagement Principale (Core Loop) :**
  > - **Entrée :** L'utilisateur saisit un Titre + Catégorie. Un LLM génère automatiquement la rareté (difficulté technique), le nombre de quêtes (granularité du projet), le matériel et le lore.
  > - **Progression :** Cocher une quête fait progresser la carte. À 4 quêtes cochées → Nv1. À 10 → Nv2.
  > - **Fin :** Toutes les quêtes cochées → carte Shiny/holographique → rejoint le Panthéon.

- [x] **0.A.2 — L'Anatomie d'une Carte :**
  > Inspirée de *Pokémon TCG Pocket*. Chaque carte "Projet" possède :
  > - **Nom :** Version "monstrisée" du projet (3 variantes : Base, Nv1, Nv2) générées par le LLM.
  > - **Type :** Catégorie du projet (Tech = Métal, Brico = Terre, Jardin = Plante...).
  > - **Stade :** Calculé sur le nombre absolu de quêtes cochées (Base < 4, Nv1 < 10, Nv2 ≥ 10, Shiny = 100%).
  > - **Rareté :** Difficulté technique évaluée par le LLM (SR, SSR, UR, LR) — indépendante du nombre de quêtes.
  > - **HP :** Temps de travail estimé × 10 (fixes, générés par le LLM).
  > - **Lore :** Texte d'ambiance humoristique (3 variantes selon le stade).
  > - **Attaques :** 1 à 2 attaques avec dégâts, générées par le LLM.
  > - **Illustration :** V1 : fond CSS abstrait par Type. V2 : image générée par Imagen (Nano Banana).

- [x] **0.A.3 — Le Système d'Évolution :**
  > L'évolution est basée sur le **nombre absolu de quêtes cochées**, pas sur un pourcentage :
  > - **0 à 3 cochées :** Stade Base.
  > - **4 à 9 cochées :** Stade Niveau 1.
  > - **10+ cochées :** Stade Niveau 2.
  > - **100% cochées :** Shiny/Holographique — prioritaire, déclenché dès la dernière quête.
  >
  > Le nombre total de quêtes plafonne les stades accessibles : une carte avec 6 quêtes passera Base → Nv1 → Shiny sans atteindre Nv2.
  >
  > **Deux axes indépendants :** Rareté ≠ Nombre de quêtes. Exemple : poser de l'enduit = SSR (technique) mais 3 quêtes. Monter une cuisine IKEA = SSR aussi, mais 10–12 quêtes.

---

### 🟩 0.B — Veille technique & Design

- [x] **0.B.1 — Benchmark Visuel :**
  > Inspirations : *Pokémon TCG Pocket*.
  > - **Cartes SSR :** Style "Full Art", illustration occupe 100% de la carte, textes en surimpression.
  > - **Cartes UR :** Dorures métalliques via gradients CSS sur bordures, titre et polices.
  > - **Cartes LR & Shiny :** Effet parallaxe 3D (tilt au survol de la souris) pour un effet premium.

- [x] **0.B.2 — Stratégie d'Acquisition d'Assets :**
  > - **V1 (MVP) :** Fonds abstraits en pur CSS par Élément/Type. Zéro image générée, zéro stockage.
  > - **V2 :** Génération d'images via Imagen (Nano Banana, même API que Gemini). Le prompt est généré et stocké en base dès la V1 dans `image_prompt` pour anticiper.
  > - **Animation parallaxe :** CSS pur + event listener natif (`onMouseMove` + CSS variables). Pas de lib d'animation externe.

---

### 🟩 0.C — Identité de Marque, Naming & Tone of Voice

- [x] **0.C.1 — Le Naming :** *Atrium*

- [x] **0.C.2 — L'Univers & Le Lore :**
  > "Pop Premium" inspiré de la clarté de Pokémon TCG Pocket. Interface lumineuse, minimaliste. Les cartes rares apportent les touches de luxe (dorures, parallaxe) qui contrastent avec la sobriété de l'app.

- [x] **0.C.3 — Le Tone of Voice :**
  > Premium, sobre et analytique. L'application adopte la posture d'un expert de collection ou d'un gérant de galerie d'art — décalé car on parle de bricolage, mais traité avec le prestige d'une pièce rare.
  >
  > Exemples :
  > - À l'ouverture : *"Ravi de vous revoir. Votre collection compte actuellement 14 pièces actives."*
  > - À la création : *"Analyse du projet en cours... Génération de la fiche d'index et de son protocole d'évolution."*
  > - En cochant une quête : *"Étape validée. Structure de la carte mise à jour."*
  > - À 100% : *"Projet finalisé. Transfert de la pièce vers votre Classeur Privé. Application de la finition holographique."*

---

## 📐 Phase 1 : La Conception Produit

### 🟩 1.A — Cadrage des Limites (Scope Control)

- [x] **1.A.1 — Le MVP en une phrase :**
  > *Atrium* permet de recenser, prioriser et mener à bien mes idées et projets de façon ludique et gratifiante, sans avoir à subir la pression d'une liste infinie de tâches ou abandonner par manque de clarté sur le premier pas à franchir.

- [x] **1.A.2 — Exclusions Absolues (V1) :**
  > - Multi-compte / partage
  > - Multi-niveau de sous-tâches
  > - Économie virtuelle (monnaie, boutique)
  > - Historique / logs d'activité
  > - Stockage d'images réels (visuels simulés en CSS)
  > - Génération d'images IA (différée en V2)

---

### 🟩 1.B — User Stories, Règles Métier & Anti-Triche

- [x] **1.B.1 — Le Système Anti-Triche Psychologique :**
  > La "Main de 5" : impossible d'avoir plus de 5 projets actifs simultanément. Pour activer un nouveau projet, il faut libérer un emplacement en mettant une carte en pause (retour Deck) ou en la complétant. Pas de suppression depuis la Main.

- [x] **1.B.2 — Règles de Gestion (RG) :**
  > Voir `SPECS_FONCTIONNELLES.md` — RG-01 à RG-06 avec le cycle de vie complet.
  > - **RG-01 :** Max 5 cartes en `HAND`.
  > - **RG-02 :** Main pleine → pause ou complétion obligatoire avant de piocher.
  > - **RG-03 :** Cartes `DECK` → quêtes et matériel gelés.
  > - **RG-04 :** Stade = quêtes cochées (absolu). Shiny = 100%, prioritaire.
  > - **RG-04a :** Rareté = difficulté technique (SR→LR), indépendante du nombre de quêtes.
  > - **RG-04b :** Quêtes = granularité du projet (3–15), indépendante de la rareté.
  > - **RG-05 :** HP fixes = temps estimé × 10.
  > - **RG-06 :** Suppression uniquement depuis `DECK`. Main et Panthéon immuables.

- [x] **1.B.3 — Parcours Critiques (User Stories) :**
  > Voir `SPECS_FONCTIONNELLES.md` — US-01 à US-05 au format Given/When/Then :
  > - **US-01 :** Création de carte (Labo → LLM → Deck)
  > - **US-02 :** Piocher une carte (Deck → Main)
  > - **US-03 :** Main pleine (blocage + libération obligatoire)
  > - **US-04 :** Progression et évolution (cocher quête → changement de stade)
  > - **US-05 :** Complétion (dernière quête → Shiny → Panthéon)

---

### 🟩 1.C — Wireframing & Ergonomie

- [x] **1.C.1 — Le Dashboard / L'Album :**
  > Structure à 4 écrans via navigation principale épurée :
  > 1. **[Main]** `/hand` — Focus absolu sur les 5 cartes actives + accès aux quêtes.
  > 2. **[Deck]** `/deck` — Vivier d'idées illimité, cartes gelées prêtes à être piochées.
  > 3. **[Panthéon]** `/pantheon` — Galerie des trophées Shiny/holographiques.
  > 4. **[Laboratoire]** `/lab` — Saisie Titre + Catégorie → génération LLM.

- [x] **1.C.2 — L'Inspecteur de Carte :**
  > Au clic sur une carte en Main : volet premium avec Lore, Attaques, et liste de Quêtes à cocher.

---

### 🟩 1.D — Copywriting & Lexique TCG

- [x] **1.D.1 — Table de Traduction du Lexique :**

  | Terme technique | Terme Atrium |
  |---|---|
  | Créer un projet | Invoquer une carte |
  | Projet en cours | Carte en Main |
  | Projet en attente | Dans le Deck |
  | Projet terminé | Au Panthéon |
  | Tâches | Quêtes d'Évolution |
  | Catégorie (Tech, Brico…) | Élément |
  | Mettre en pause | Remettre dans le Deck |

---

## 💻 Phase 2 : L'Architecture & La Stack Technique

### 🟩 2.A — Sélection de la Stack

- [x] **2.A.1 — Modélisation des Données :**
  > 3 tables : `cards` (état, rareté, HP, lore par stade, attaques, image_prompt), `quests` (titre, instruction, ordre, is_completed), `materials` (nom, quantité, is_acquired).
  > La progression n'est jamais stockée — calculée dynamiquement depuis `quests`.

- [x] **2.A.2 — Scalabilité Cachée :**
  > Colonne `user_id` (UUID) dans `cards` dès la V1. Filtrée de manière transparente en solo. Prête pour un futur multi-compte sans refactorisation.

- [x] **2.A.3 — Choix du Framework et Services :**
  > Voir `ADR.md` — ADR-01 à ADR-06 avec justifications et alternatives écartées.

---

### 🟩 2.B — Documents de Référence

- [x] **2.B.1 — ADR.md :** ✅ Créé et complété (ADR-01 à ADR-06).
- [x] **2.B.2 — SPECS_FONCTIONNELLES.md :** ✅ Créé avec modèle de données, RG, US et schéma JSON LLM.
- [x] **2.B.3 — CLAUDE.md :** ✅ Créé avec pièges, conventions et règles métier pour Claude Code.

---

## ⚙️ Phase 3 : L'Infrastructure & La Phase 0 Technique

- [ ] **3.A — Initialisation du projet local & Git** (`npx create-next-app@latest atrium`)
- [ ] **3.B — Configuration CI/CD** (GitHub Actions + Vercel)
- [ ] **3.C — Liaison Base de Données** (Supabase → `.env.local`)
- [ ] **3.D — Premier déploiement Vercel** + URL notée dans `CLAUDE.md`

---

## 🚀 Phase 4 : Le Développement

- [ ] **4.1 — Feature 1 :** Afficher une carte statique stylisée (composant `CardBase.tsx`)
- [ ] **4.2 — Feature 2 :** Génération LLM + insertion en base (Laboratoire + `api/generate`)
- [ ] **4.3 — Feature 3 :** Main + Inspecteur de carte + cochage de quêtes
- [ ] **4.4 — Feature 4 :** Deck + pioche + règle Main pleine
- [ ] **4.5 — Feature 5 :** Évolution visuelle + Panthéon + effet Shiny
