# Feature E — Découpage IA d'une quête

> Cycle de refonte, issue [#149](https://github.com/ouro84/atrium/issues/149). Règle : **RG-24** (`SPECS_FONCTIONNELLES.md`).
> Ordre d'exécution : **après [#150](https://github.com/ouro84/atrium/issues/150)** (client GLM) et après Dodojo #151.

## Problème résolu

Certaines quêtes générées sont trop grosses pour être faites d'une traite (« Poser le carrelage »). Les découper à la main est fastidieux. E propose un découpage en sous-étapes, que l'utilisateur relit et corrige avant de l'enregistrer.

## Parcours utilisateur

1. Sur une carte `HAND`, menu **« ⋯ »** d'une quête non cochée et sans sous-étape → **« Découper avec l'IA »**.
2. Chargement, puis **prévisualisation éditable** : 2 à 5 sous-étapes proposées ; l'utilisateur peut renommer, supprimer et ajouter (au moins 1 sous-étape).
3. **« Valider »** enregistre les sous-étapes (la quête passe sous RG-07) ; **« Relancer »** redemande une proposition ; **« Annuler »** ne change rien.

## Règles métier

### RG-24 — Découpage IA

- **Éligibilité :** carte `HAND`, quête **non cochée** et **sans sous-étape**. Vérifié côté serveur, à la proposition comme à l'enregistrement.
- **Contexte du prompt :** titre du projet (`origin_title`, repli sur `name_base`), catégorie, titre et détail de la quête, titres des autres quêtes de la carte (pour éviter les doublons). Ni rareté ni lore.
- **Sortie :** JSON strict `{ "steps": string[] }`, **2 à 5** éléments, libellés ≤ 120 caractères, à l'infinitif et actionnables. Hors format → erreur, rien n'est proposé.
- **Aucune écriture avant validation :** la proposition n'est jamais persistée. L'enregistrement passe par la Server Action d'édition (RG-19 : bornes, recalcul, `last_activity_at`).
- **Pas de relance automatique** en cas d'échec LLM.
- Après découpage, une quête déjà envoyée dans Dodojo n'est plus une feuille : voir RG-26.

## Textes

- Échec LLM ou format invalide : « Découpage impossible pour le moment — réessaie. »
- Quête devenue inéligible entre-temps (cochée, découpée, carte remisée) : « Cette quête ne peut plus être découpée. »

## Impact sur le modèle de données

Aucun. Utilise `quest_steps` existante.

## Critères d'acceptation

Livré par #182 (logique, route, menu partagé) et la PR b de #162 (entrée de menu, prévisualisation). Mock du LLM : les tests moquent les adaptateurs (`lib/llm.split.test.ts`) et la route (`lib/quest-split-client.test.ts`, `QuestSplitPanel.test.tsx`) ; aucun e2e n'appelle le LLM.

- [x] Entrée « Découper avec l'IA » visible seulement sur une quête éligible.
- [x] Prompt construit avec le contexte listé (test unitaire du builder) ; validation stricte de la sortie 2–5 (tests de bornes).
- [x] Prévisualisation éditable ; rien n'est écrit avant « Valider ».
- [x] Éligibilité revérifiée à l'enregistrement (test).
- [x] Mock du client LLM en CI (pas d'appel réel), comme `/api/generate`.

## Hors périmètre

- Découpage d'une quête qui a déjà des sous-étapes, ou cochée.
- Découpage en masse de toutes les quêtes d'une carte.
