# Design — Durcissement prompts & format Gemini (issue #21)

> Date : 2026-07-03
> Issue : [#21](https://github.com/ouro84/atrium/issues/21) — chore: travailler les prompts et les formats à envoyer à l'IA
> Dépend de : #20 (formulaire avancé, livré), #23 (sous-étapes, livré)

## Contexte

`lib/gemini.ts` génère les fiches carte via Gemini (`buildPrompt` → `RESPONSE_SCHEMA` → `validateGeneratedCard`). L'issue #21 identifie 4 axes d'amélioration : qualité créative (lore/noms), granularité des quêtes, calibration rareté/HP, robustesse du format. Le critère d'acceptation est explicite : **la robustesse est verrouillée par des tests, la qualité créative est jugée à l'œil (non bloquant)**.

## Décisions de cadrage

- **Sous-étapes (`quest_steps`) restent optionnelles** (RG-07 inchangée) : le LLM décide de les peupler ou non, quête par quête. On durcit uniquement la validation de leur *forme* quand elles existent — déjà fait (I-53a→e). Aucun changement de comportement ici.
- **Un seul PR** : `buildPrompt`, `RESPONSE_SCHEMA` et `validateGeneratedCard` partagent les mêmes fichiers et évoluent ensemble.
- **Pas de few-shot complet** dans le prompt : on renforce les consignes textuelles + ancres de calibration courtes, on n'ajoute pas d'exemple de carte entière (risque de plagiat de style/valeurs par le LLM, prompt plus long, sur-ingénierie pour un critère d'acceptation "jugé à l'œil").
- **Gap découvert en cours d'analyse** : `buildPrompt` demande `null` pour `name_nv1`/`lore_nv1`/`name_nv2`/`lore_nv2` quand le projet a < 4 quêtes, mais `RESPONSE_SCHEMA` type ces champs en `string` simple (non `nullable`, non `required`). Une valeur `null` littérale violerait le schéma côté API Gemini. Fix : le prompt doit dire d'**omettre** ces champs, pas de mettre `null` — cohérent avec le schéma tel qu'il est déjà (champs non requis).
- **`minItems`/`maxItems` sont supportés par `responseSchema`** (vérifié dans la doc Gemini structured output), contrairement à `minLength`/`pattern`. On peut donc pousser les bornes 3–15 sur `quests` et ≥1 sur `materials` côté schéma API, en plus du validateur applicatif existant.

## Changements

### 1. `buildPrompt` (lib/gemini.ts)

Le template reste une fonction unique retournant une string (pas de restructuration en sous-modules — YAGNI pour un prompt qui reste un seul bloc cohérent). Ajouts :

- **Anti-clichés** : consigne explicite d'éviter les noms génériques sans lien avec le projet réel (ex. "Le Titan", "Le Colosse" utilisés hors-contexte) — le nom doit référencer un trait concret du titre/catégorie fournis.
- **Ancres de rareté** (RG-04a, reprises de `SPECS_FONCTIONNELLES.md`) : SR = changer une ampoule (compétence courante), SSR = poser de l'enduit / monter une cuisine IKEA (technique, apprentissage), UR = risque d'erreur élevé ou outil spécialisé, LR = maîtrise rare, quasi-professionnelle.
- **Rappel granularité** (RG-04b) : le nombre de quêtes (3–15) reflète le nombre d'étapes distinctes du projet, indépendamment de la rareté — évite que le LLM couple les deux axes.
- **Fix nv1/nv2** : remplace "utilise `null` si < 4 quêtes" par "omets ces 4 champs si < 4 quêtes" pour `name_nv1`/`lore_nv1`/`name_nv2`/`lore_nv2`.

Le bloc "Contraintes utilisateur" (hints #20 : rareté/durée/commentaire forcés) est conservé tel quel, positionné après les ancres.

### 2. `RESPONSE_SCHEMA` (lib/gemini.ts)

- `quests` : ajout `minItems: 3, maxItems: 15`.
- `materials` : ajout `minItems: 1`.
- `steps` : inchangé (déjà `required: ['sequence_order', 'label']` sur les items ; pas de `minItems` — un tableau vide `[]` doit rester valide, cf. RG-07).
- `name_nv1`/`lore_nv1`/`name_nv2`/`lore_nv2` : inchangés (déjà non `required`, pas de `nullable` ajouté — cohérent avec le fix "omets" côté prompt).
- La constante devient **exportée** (`export const RESPONSE_SCHEMA`) pour être testable directement en unitaire.

### 3. `validateGeneratedCard` (lib/gemini.ts)

**Aucun changement.** Les bornes citées par l'issue (quêtes 3–15, materials ≥ 1, hp > 0, forme des `steps`) sont déjà implémentées et testées (U-37, U-38b, I-53a→e). Le seul gap réel identifié (nv1/nv2 null vs omit) est un problème de *schéma API*, pas de *validation applicative* — le validateur ne vérifie déjà pas ces 4 champs.

### 4. Tests (`lib/gemini.test.ts`)

Tous unitaires, aucun appel réseau (la détection de panne réelle reste `npm run check:gemini` / smoke prod) :

- `buildPrompt` contient une ancre de rareté reconnaissable (ex. mention "ampoule" pour SR, ou vérif que le mot "SR" est associé à un exemple concret).
- `buildPrompt` contient le rappel granularité indépendante de la rareté.
- `buildPrompt` dit "omets" (pas "null") pour nv1/nv2 — remplace toute assertion existante qui présumerait l'ancienne formulation.
- `buildPrompt` contient une consigne anti-clichés sur les noms.
- `RESPONSE_SCHEMA.properties.quests.minItems === 3` et `.maxItems === 15`.
- `RESPONSE_SCHEMA.properties.materials.minItems === 1`.

Pas de nouveau test d'intégration Supabase — l'insert complet `cards+quests+quest_steps+materials` est déjà couvert par la suite issue #23 ; aucun cas précis manquant identifié pour #21.

### 5. Documentation (`CLAUDE.md`)

Ajout d'une entrée dans "Pièges et décisions non-évidentes" :

> **`name_nv1`/`lore_nv1`/`name_nv2`/`lore_nv2` = omis, jamais `null`** — Le `RESPONSE_SCHEMA` Gemini les type en `string` simple (non `nullable`, non `required`). Le prompt doit donc dire "omets ces champs" et non "mets `null`" pour un projet < 4 quêtes — une valeur `null` littérale violerait le schéma côté API. Le validateur ne les vérifie pas (absents des checks), donc absence = OK.

Aucune autre mise à jour doc : pas de nouvelle règle de gestion, RG-04a/04b/05 sont renforcées (calibration/consignes) mais pas réécrites — conforme à l'issue ("Pas de RG nouvelle").

## Hors périmètre

- Qualité créative des sorties : jugée à l'œil après implémentation, pas de grille de test automatisée (critère d'acceptation explicite de l'issue).
- Restructuration de `buildPrompt` en sous-modules/constantes séparées (ancres extraites en tant que constante nommée serait un raffinement possible mais non nécessaire ici — une seule fonction reste lisible).
- Nouveaux tests d'intégration Supabase au-delà de la couverture #23 existante.

## Vérification

- [ ] `npm run test:run` — nouveaux cas `lib/gemini.test.ts` passent, aucune régression sur la suite existante (U-37→39, I-53a→e).
- [ ] `npm run lint` + `npm run build`.
- [ ] Revue manuelle rapide de 2-3 générations réelles (`npm run check:gemini` ou Labo en dev) pour valider le ressenti qualité — non bloquant.
- [ ] `CLAUDE.md` mis à jour dans le même commit (règle du fichier).
