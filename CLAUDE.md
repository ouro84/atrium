# Contexte projet — Atrium

> Dernière mise à jour : 2026-06-28
> Stack : Next.js (App Router) + TypeScript Strict + Supabase + Vercel + Tailwind CSS v4 + Gemini Flash

---

## Règle de mise à jour de ce fichier

Ce fichier est un critère de merge. Toute PR qui introduit un nouveau piège,
modifie une convention, ou solde une dette documentée ici doit mettre ce fichier
à jour dans le même commit.

Cas déclencheurs :
- Nouveau comportement non-évident découvert pendant le dev
- Convention modifiée (nommage, structure, workflow Git)
- Dette soldée → supprimer ou annoter l'entrée concernée
- Nouvelle dépendance avec comportement non-standard
- Changement de version majeure d'une lib

---

## Ce projet en une phrase

Atrium est un gestionnaire de projets personnels solo (Tech, Bricolage, Jardinage…) gamifié sous forme de jeu de cartes à collectionner — inspiré de Pokémon TCG Pocket — utilisé sur desktop via navigateur.

---

## Documents de référence — lire en début de session

| Fichier | Rôle |
|---------|------|
| `SPECS_FONCTIONNELLES.md` | Périmètre MVP, modèle de données, règles métier (RG-01 à RG-05), schéma JSON LLM — source de vérité pour toute décision de code |
| `ADR.md` | Stack, conventions Git, secrets, décision LLM (ADR-04) |

**Lire `SPECS_FONCTIONNELLES.md` et `ADR.md` avant toute session de code.**
Ne jamais improviser un choix que ces documents ont déjà tranché.

---

## Stack technique

| Rôle | Techno | Version |
|------|--------|---------|
| Framework full-stack | Next.js (App Router) | latest |
| Base de données | Supabase (PostgreSQL) | — |
| Hébergement | Vercel | — |
| CSS | Tailwind CSS v4 | v4.x |
| Icônes | Lucide React | latest |
| Typage | TypeScript strict | — |
| LLM génération | Google Gemini Flash | free tier |
| Versioning | Git + GitHub | — |
| Tests unitaires + intégration | Vitest | — |
| Tests e2e | Playwright | Phase 2+ |

---

## Structure de dossiers cible

```
atrium/
├── app/
│   ├── layout.tsx              # Layout global
│   ├── page.tsx                # Redirect vers /hand
│   ├── hand/page.tsx           # Écran Main (5 cartes actives)
│   ├── deck/page.tsx           # Écran Classeur / Deck (idées en attente)
│   ├── pantheon/page.tsx       # Écran Panthéon (cartes Shiny terminées)
│   ├── lab/page.tsx            # Écran Laboratoire (création de carte)
│   └── api/
│       └── generate/route.ts   # Route Handler LLM — appels Gemini côté serveur
├── components/
│   ├── ui/                     # Composants génériques (boutons, modals...)
│   ├── card/                   # Composants carte (CardBase, CardInspector, CardHolo...)
│   └── quest/                  # Composants quêtes (QuestList, QuestItem...)
├── lib/
│   ├── supabase/
│   │   ├── client.ts           # createBrowserClient
│   │   └── server.ts           # createServerClient
│   ├── gemini.ts               # Client Gemini + logique retry
│   └── card-evolution.ts       # Calcul du stade d'évolution (logique pure, testable)
├── types/
│   └── index.ts                # Types TypeScript partagés (Card, Quest, Material...)
├── public/
├── .env.local                  # Secrets — JAMAIS dans Git
├── .env.example                # Template variables — dans Git
└── CLAUDE.md
```

---

## Outils disponibles

| Outil | Usage |
|-------|-------|
| `gh` (GitHub CLI) | Gérer le backlog GitHub Projects, créer des PRs, lister les issues |
| Supabase CLI | Migrations, introspection de schéma |

---

## Conventions — non négociables

### Commits
Format : `type: description courte`

| Type | Usage |
|------|-------|
| `feat:` | Nouvelle fonctionnalité |
| `fix:` | Correction de bug |
| `chore:` | Maintenance (dépendances, config) |
| `refactor:` | Réécriture sans changement de comportement |
| `test:` | Ajout ou modification de tests |
| `docs:` | Documentation uniquement |

### Workflow Git
- `main` = branche de production, toujours déployable
- Une branche par feature : `feat/nom-de-la-feature`
- **Jamais de push direct sur `main`.** Tout changement passe par une branche + Pull Request.
- **Jamais de merge sur `main` avant que la CI de la PR soit verte.** Zéro exception.
- Après merge, supprimer la branche feature.

### Secrets
- `.env.local` dans `.gitignore` — jamais commité
- `.env.example` commité avec les noms de variables, sans valeurs
- Variables requises : `NEXT_PUBLIC_SUPABASE_URL`, `GEMINI_API_KEY`

---

## Règles de code

1. **TypeScript strict partout.** Corriger les erreurs de typage, ne pas les contourner avec `any`.
2. **`app/` pour l'UI, `lib/` pour la logique.** La logique métier dans `lib/` se teste sans lancer le navigateur.
3. **Trois états UI minimum.** Tout écran gère : loading, error, empty.
4. **Jamais de `try/catch` vide.** Toute erreur capturée est loggée ou affichée.
5. **Mobile-first.** Tailwind : classes base = mobile, `md:` = desktop.

---

## Pièges et décisions non-évidentes

**Tailwind v4 ≠ v3** — La majorité des exemples en ligne et du corpus d'entraînement des LLMs est sur Tailwind v3. La syntaxe de certaines classes a changé en v4 (notamment les variants, la config). En cas de doute sur une classe, vérifier la [doc officielle v4](https://tailwindcss.com/docs) avant de commiter. Ne pas copier-coller des snippets v3 sans vérification.

**`current_progression` n'existe pas en base** — La progression d'une carte n'est jamais stockée. Elle se calcule toujours depuis `quests` : `COUNT(*) FILTER (WHERE is_completed = true) / COUNT(*)`. Ne jamais créer ce champ ni le cacher dans un state React non synchronisé.

**Stade d'évolution = nombre absolu de quêtes cochées** — Pas un pourcentage. Seuils : 0–3 cochées = Base, 4–9 = Nv1, 10+ = Nv2, 100% = Shiny. La logique est dans `lib/card-evolution.ts`, elle est la seule source de vérité. Ne pas recalculer inline dans les composants.

**Appels LLM côté serveur uniquement** — `GEMINI_API_KEY` ne doit jamais transiter côté client. Tous les appels Gemini passent par `app/api/generate/route.ts`. Tout composant qui a besoin de génération appelle cette route via `fetch`, jamais l'API Gemini directement.

**Génération LLM = tout ou rien** — Aucune carte n'est écrite en base si le JSON retourné par Gemini est invalide ou incomplet. Valider le schéma avant tout `INSERT`. Voir les règles de validation dans `SPECS_FONCTIONNELLES.md`.

**Retry LLM : 1 seul retry, délai fixe 2s** — En cas de timeout ou rate-limit Gemini, on retente une fois après 2 secondes. Si le second appel échoue, on retourne une erreur lisible à l'utilisateur. Logique centralisée dans `lib/gemini.ts`, ne pas dupliquer dans les routes.

**Gemini JSON mode : utiliser `responseSchema`** — Ne pas se contenter de `response_mime_type: "application/json"`. Passer le `responseSchema` typé à l'API pour forcer la structure et éliminer les hallucinations de format. Le schéma de référence est dans `SPECS_FONCTIONNELLES.md`.

---

## Règles métier critiques (résumé)

Détail complet dans `SPECS_FONCTIONNELLES.md`.

- **RG-01** : Max 5 cartes en état `HAND` simultanément.
- **RG-02** : Main pleine → obligation d'archiver, mettre en pause ou défausser avant d'en activer une nouvelle.
- **RG-03** : Carte en `DECK` → quêtes et matériel gelés, aucune interaction possible.
- **RG-04** : Stade calculé sur quêtes cochées (absolu). Shiny déclenché à 100%, prioritaire.
- **RG-04a** : Rareté = difficulté technique (SR→LR), indépendante du nombre de quêtes.
- **RG-04b** : Nombre de quêtes = granularité du projet (3–15), indépendant de la rareté.
- **RG-05** : HP fixes, indexés sur le temps estimé (10 HP = 1h).

---

## URL de production

https://atrium-lime.vercel.app/
