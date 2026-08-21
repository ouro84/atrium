# Charte de design des créatures — analyse du Pokédex et refonte des prompts d'illustration

> Issue : [#142](https://github.com/ouro84/atrium/issues/142)
> Date : 2026-08-21
> Statut : spec validée, plan d'implémentation écrit (`docs/superpowers/plans/2026-08-21-charte-design-creatures-issue-142.md`)

---

## 1. Problème

Les illustrations de carte viennent de la cascade de providers gratuits (#25). Le prompt envoyé aux providers est la concaténation de deux morceaux :

- `image_prompt_base` / `image_prompt_nv1` / `image_prompt_nv2`, générés par Gemini (`buildPrompt`, `lib/gemini.ts`) ;
- un `STYLE_SUFFIX` fixe de 367 caractères, ajouté en code (`lib/image-gen.ts`, RG-13).

L'issue #131 a imposé une liste de 5 archétypes par élément (`ELEMENT_ARCHETYPES`) pour corriger la dérive « tout est un insecte ». Elle a contraint **l'espèce** ; elle n'a rien dit de la **charte de design**. Cinq symptômes en usage réel :

1. **Convergence intra-liste.** L'insecte générique a laissé place au coléoptère. Une liste plate laisse un favori émerger, et une consigne de diversité en prose ne suffit pas — #131 l'a déjà tenté.
2. **Patterns récurrents entre cartes** (« chat → tigre »), indépendants du projet.
3. **Bestiaire intégralement animal.** Les 6 listes ne contiennent que de l'animal réel, à l'exception de `golem` (deux occurrences).
4. **Aucun fil conducteur d'évolution.** La consigne « répète les traits distinctifs aux 3 stades » est de la prose adressée au LLM : chaque `image_prompt_nvX` est réécrit de zéro.
5. **Rien ne pilote le capital sympathie.** Ni `buildPrompt` ni `STYLE_SUFFIX` ne contraignent proportions, yeux, silhouette, posture ou palette.

---

## 2. Méthode d'analyse

### 2.1 Échantillon

20 espèces par `CardType`, **générations 1 à 3 strictement** (n° de Pokédex national ≤ 386), lignes d'évolution complètes prioritaires. 6 × 20 = **120 emplacements**, **115 images distinctes** — cinq espèces à double type comptent dans deux pools (Steelix, Magnéti, Magnéton, Voltorbe, Électrode).

Mapping `CardType` → type Pokémon :

| `CardType` | Type(s) Pokémon | Candidats gen 1-3 |
|---|---|---|
| `FIRE` | Feu | 28 |
| `WATER` | Eau | 78 |
| `LIGHTNING` | Électrik | 21 |
| `PLANT` | Plante | 41 |
| `EARTH` | Sol ∪ Roche | 59 |
| `METAL` | Acier + 5 artificiels non-Acier | 15 + 5 |

Acier ne compte que **15** espèces en gen 1-3, moins que les 20 demandés. Le pool a été complété par cinq créatures artificielles hors type Acier — Voltorbe, Électrode, Porygon, Porygon2, Métamorph — plutôt que d'étendre à la gen 4. Balbuto et Kaorine, également artificiels, ont été écartés : de type Sol, ils étaient déjà dans le pool Terre.

### 2.2 Quota non-animal

Le quota visé était de 6 non-animaux sur 20 (sur-représentation volontaire du manque identifié). Atteint :

| `CardType` | non-animal / 20 | lignes distinctes |
|---|---|---|
| `FIRE` | 6 | 10 |
| `WATER` | 9 | 10 |
| `LIGHTNING` | **4** | 11 |
| `PLANT` | 13 | 10 |
| `EARTH` | 9 | 11 |
| `METAL` | 14 | 13 |

Foudre reste à 4 : Électrik gen 1-3 ne compte que Magnéti, Magnéton, Voltorbe et Électrode comme non-animaux. Le quota n'a pas été gonflé artificiellement.

### 2.3 Support visuel

**Official artwork** (dépôt PokeAPI, ~475 × 475, fond transparent) exclusivement. Les sprites in-game 64 × 64 ont été écartés : ils mesurent des contraintes matérielles GBA (16 couleurs, grille de pixels), pas des principes transposables à un modèle de diffusion.

Un contrôle de lisibilité distinct a été fait en réduisant 12 sujets à **220 × 154 px**, la taille réelle d'`artZone` sur une carte de 220 px de large (ratio 10/7, dérivé de `aspect-ratio: 5/7` sur `.card` × `flex: 0 0 50%` sur `.artZone`).

### 2.4 Ce qui est mesuré, ce qui est jugé

Distinction à respecter en relisant les résultats.

**Mesuré programmatiquement sur les 120 emplacements** (`sharp`, seuil d'opacité alpha ≥ 128) : bounding box du sujet et son ratio, remplissage de la bounding box, asymétrie verticale du masque, part des pixels dans la bande externe de 20 %, nombre de teintes couvrant ≥ 2 % et ≥ 5 % de la surface (quantification 4 bits par canal), part des 3 teintes dominantes, écart-type de luminance, saturation moyenne.

**Jugé visuellement sur 41 sujets** (5 planches de contact groupées par ligne d'évolution) : ratio tête/corps, taille et convention de rendu des yeux, expression de la bouche, posture, nature de l'appendice signature, mécanisme d'escalade, traitement du contour et de l'ombrage.

Une métrique a été **écartée après coup** : le rapport entre la bounding box et le cadre de l'image sortait à 0,907 pour les 115 images. C'est la convention de cadrage du dépôt PokeAPI, pas une propriété de design.

### 2.5 Harnais

Jetable, exécuté dans le répertoire de scratchpad, rien n'est committé — ni les scripts, ni les 115 images (assets Nintendo). Reproductible depuis cette spec : liste des espèces (§ 2.1 et annexe), métriques listées en § 2.4, URL des artworks `raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/{id}.png`.

Note d'environnement : le module `ssl` de Python échoue sur le CA de l'entreprise (`CERTIFICATE_VERIFY_FAILED: Basic Constraints of CA cert not marked critical`). Le harnais passait par `curl` comme transport.

---

## 3. Résultats mesurés

Médianes sur 120 emplacements.

| Métrique | Ensemble |
|---|---|
| Teintes couvrant ≥ 5 % de la surface | **5** |
| Teintes couvrant ≥ 2 % | 11 |
| Part des 3 teintes dominantes | 0,359 |
| Remplissage de la bounding box | 0,497 |
| Ratio de la bounding box (l/h) | 1,038 |
| Asymétrie verticale | 0,283 |
| Part des pixels en bande externe | 0,442 |
| Écart-type de luminance | 57,4 |
| Saturation moyenne | 0,304 |

**Le résultat principal est l'homogénéité.** Le nombre de couleurs dominantes vaut 5 dans les 6 types et les 4 familles, sans exception. Le remplissage reste dans une bande étroite de 0,46 à 0,54. Le système de design tient sur cinq couleurs et une silhouette à moitié pleine, quelle que soit l'espèce représentée — c'est ce qui justifie une charte **universelle en code** plutôt qu'une charte par élément.

### 3.1 Ce qui varie, par famille

| Famille | n | Remplissage | Asymétrie | Saturation |
|---|---|---|---|---|
| animal réel | 27 | 0,512 | **0,337** | 0,316 |
| animal fantastique | 38 | 0,469 | 0,317 | **0,351** |
| minéral-élémental | 34 | 0,508 | 0,232 | 0,312 |
| objet-mécanique | 21 | 0,541 | **0,238** | **0,219** |

Deux écarts nets et exploitables : les non-animaux sont sensiblement plus **symétriques** (0,23 contre 0,34) et les objets-mécaniques nettement moins **saturés** (0,22 contre 0,35).

### 3.2 Ce qui varie, par position dans la ligne d'évolution

| Position | n | Remplissage | Bande externe | Teintes ≥ 2 % |
|---|---|---|---|---|
| base | 44 | **0,546** | 0,457 | 11 |
| intermédiaire | 20 | 0,485 | 0,416 | 11 |
| finale | 41 | **0,470** | 0,427 | 12 |

Delta médian mesuré sur les 41 lignes complètes de l'échantillon : remplissage −0,035, teintes ≥ 2 % +1, bande externe −0,029, asymétrie −0,005.

Les formes de base sont **mesurablement plus ramassées** que les formes finales, et les formes finales portent une couleur dominante de plus. L'asymétrie ne bouge pas : l'escalade n'est pas un déséquilibre.

---

## 4. Résultats jugés visuellement

Sur les 41 sujets des planches de contact.

### 4.1 Ratio tête/corps — le levier dominant

Estimation visuelle, exprimée en fraction de la hauteur totale du sujet :

| Sujet | Position | Tête |
|---|---|---|
| Pichu | base | ~1/2 |
| Pikachu, Carapuce | base / nv1 | ~2/5 |
| Salamèche, Bulbizarre | base | ~1/3 |
| Reptincel, Raichu | nv1 / finale | ~2/7 |
| Embrylex | base | ~3/10 |
| Dracaufeu, Tortank, Tyranocif | finale | ~1/5 |

C'est le levier de loin le plus puissant du capital sympathie, devant tout le reste. Une créature à tête d'un tiers de sa hauteur est attachante même sans autre traitement ; une créature à tête d'un cinquième ne l'est jamais, quelles que soient ses couleurs.

### 4.2 Yeux — deux conventions, pas plus

1. **Orbe noir uni avec un unique reflet blanc** (Pichu, Pikachu, Granivol). Maximum de sympathie, aucune ambiguïté d'expression.
2. **Sclère blanche et iris coloré large** (Salamèche, Carapuce, Bulbizarre). Plus expressif, permet le regard.

Dans les deux cas : yeux **larges, très espacés, placés bas** sur la tête. Au stade final, l'œil se réduit, se plisse, l'iris devient une fente et un sourcil apparaît — Reptincel, Dracaufeu, Grolem, Tyranocif.

### 4.3 Bouche, posture, contour

- **Bouche.** Base : ouverte, souriante, sans dents visibles. Finale : crocs visibles, mâchoire ouverte.
- **Posture.** Quatre membres courts et épais, pieds larges, debout, **trois-quarts face**. Sur les 41 sujets, aucun de profil pur, aucun de dos.
- **Rendu.** Contour sombre d'épaisseur uniforme, ombrage cel à deux tons. Jamais de rendu peint ou photographique.

### 4.4 Appendice signature — le vrai fil conducteur

Chaque ligne porte **un** élément présent aux trois stades, qui grandit ou s'ouvre, et n'est jamais remplacé : flamme de queue (Salamèche), carapace (Carapuce), bulbe devenant fleur (Bulbizarre), joues rondes et queue en éclair (Pichu), aimants en fer à cheval (Magnéti), joyau central (Stari), losanges sombres du ventre (Embrylex).

**C'est cela le fil conducteur, pas « la même espèce ».** Notre prompt actuel demande la mauvaise chose : il exige la conservation de l'espèce, ce qui n'est ni suffisant — deux dessins de la même espèce peuvent n'avoir aucun lien visuel — ni ce que fait réellement le corpus.

La palette est également invariante sur la ligne : deux couleurs plus un accent, conservées du premier au dernier stade. Une seule rupture dans l'échantillon, Magicarpe → Léviator, célèbre précisément parce qu'elle est l'exception.

### 4.5 Quatre mécanismes d'escalade distincts

1. **Appendice qui casse la silhouette** — ailes de Dracaufeu, canons de Tortank, fleur de Florizarre.
2. **Multiplication de l'unité** — Magnéti → Magnéton (1 module → 3 fusionnés), Noeunoeuf → Noadkoko, Taupiqueur → Triopikeur.
3. **Durcissement géométrique** — Stari → Staross, Kokiyas → Crustabri, Terhal → Métalosse.
4. **Lissage** — Porygon → Porygon2, facettes angulaires devenant arrondies. Contre-exemple isolé, **non retenu**.

Le mécanisme suit la **famille**, pas le registre : les objets escaladent par multiplication de modules, pas par masse musculaire.

### 4.6 Lisibilité à la taille réelle d'`artZone`

Sur les 12 sujets réduits à 220 × 154 :

- **Survivent** Électrode, Stari, Pikachu — deux couleurs et une forme qui remplit le cadre.
- **Échouent** Racaillou (gris désaturé sur fond clair, sujet trop petit dans le cadre) et Métalosse (bleu sombre, pattes fines, la masse devient illisible). Les ailes de Dracaufeu perdent tout détail interne.

Contraintes qui en découlent : le sujet doit **remplir le cadre**, tenir une **masse franche**, éviter les **appendices fins**, garder une palette **saturée** et un **contraste sujet/fond**. Le détail interne est perdu de toute façon — inutile de le demander.

### 4.7 Tous les stades de base ne sont pas mignons

Le corpus contredit l'hypothèse d'un « base toujours mignon ». Embrylex n'est pas mignon, Racaillou est grognon, Onix ne l'est à aucun stade, Voltorbe a des yeux fâchés, Cacturne est sinistre. Hors de nos six éléments, Tadmorv et Smogo (type Poison) illustrent la même chose de façon plus tranchée.

Le corpus ne comporte pas un axe unique du mignon vers l'imposant, mais **trois registres de traitement** :

| Registre | Traits | Exemples de l'échantillon |
|---|---|---|
| **mignon** | néoténie poussée : tête énorme, yeux orbes, bouche souriante | Pichu, Carapuce, Granivol, Simularbre |
| **brut** | jamais mignon à aucun stade : traits épais, yeux plissés sous un sourcil, texture sale ou grossière, bouche tordue | Racaillou, Embrylex, Onix, Voltorbe, Cacturne |
| **noble** | aucune expression : géométrie et symétrie à la place du visage, œil unique ou joyau central, surface facettée | Stari, Porygon, Terhal, Registeel, Airmure |

Deux registres ne suffiraient pas : Stari et Racaillou sont tous deux non mignons mais n'ont visuellement rien en commun — l'un est impassible et géométrique, l'autre expressif et grossier. Les fondre produirait une consigne floue, donc un rendu au hasard.

---

## 5. Charte retenue

Deux couches, conformément à la décision de cadrage : les valeurs chiffrées ci-dessous servent de justification et de critère de revue, **elles ne vont pas dans le prompt**. Un modèle de diffusion n'honore pas « head 30 % of body height » ; il honore « oversized head, larger than the torso ».

| Axe | Valeur cible | Origine |
|---|---|---|
| Couleurs dominantes (≥ 5 % de surface) | 5 | mesuré |
| Structure de palette | 2 couleurs + 1 accent, invariante sur la ligne | jugé |
| Remplissage de la bounding box | 0,55 en base → 0,47 en finale | mesuré |
| Ratio tête/corps | ~1/3 en base → ~1/5 en finale, **modulé par le registre** | jugé |
| Symétrie | forte pour objet-mécanique et minéral-élémental, libre pour les animaux | mesuré |
| Saturation | ~0,30, plus basse (~0,22) pour objet-mécanique | mesuré |
| Vue | trois-quarts face, debout, corps entier | jugé |
| Rendu | contour sombre uniforme, ombrage cel deux tons | jugé |
| Fond | uni, plat, contrastant avec le sujet | jugé |
| Appendice signature | un seul, présent aux 3 stades, qui grandit ou s'ouvre | jugé |

---

## 6. Architecture

### 6.1 Deux axes orthogonaux, tirés en code

```ts
type CreatureFamily = 'animal-reel' | 'animal-fantastique' | 'objet-mecanique' | 'mineral-elemental';
type CreatureRegister = 'mignon' | 'brut' | 'noble';
```

`famille` et `registre` sont tirés indépendamment par un hash stable de `(titre du projet, élément)`, avec deux sels distincts. Déterministe, donc testable, et gratuit — aucun appel réseau. Le LLM ne choisit plus la famille : il choisit seulement l'archétype **dans** la case imposée, seul endroit où la pertinence au projet peut s'exprimer.

Pourquoi pas le LLM : c'est exactement le choix qu'on lui a laissé en #131, et il a produit trois insectes sur quatre. Un modèle à température basse a un favori et y reste.

Répartition du tirage : famille uniforme sur 4 ; registre pondéré **mignon 4/10, brut 3/10, noble 3/10**, pour que le mignon ne domine pas sans pour autant devenir minoritaire.

### 6.2 Table d'archétypes

`ELEMENT_ARCHETYPES` est **remplacé** par `CREATURE_ARCHETYPES: Record<CardType, Record<CreatureFamily, string[]>>` — produit croisé complet, 24 cases, 3 archétypes chacune, 72 entrées. Le registre ne touche pas cette table : il ne pilote que le rendu. L'indexer aussi par registre imposerait 216 entrées pour un gain nul.

| Élément | animal réel | animal fantastique | objet-mécanique | minéral-élémental |
|---|---|---|---|---|
| **FIRE** | salamandre, chien de meute, taureau | dragonnet, phénix, chimère à crinière de flammes | forge ambulante, lanterne-braise, chaudron animé | coulée de lave vivante, braise incandescente, obsidienne fissurée |
| **WATER** | poisson, grenouille, tortue aquatique | serpent de mer, hippocampe royal, kraken miniature | pompe à eau animée, scaphandre vivant, arrosoir de cuivre | coquillage nacré, méduse translucide, corail vivant |
| **LIGHTNING** | rongeur, oiseau rapace, félin véloce | dragon de foudre, oiseau-tonnerre, lièvre-éclair à cornes | bobine électrique, ampoule animée, dynamo sur pattes | noyau de plasma, quartz électrostatique, sphère de foudre |
| **PLANT** | reptile feuillu, petit mammifère mousseux, insecte-feuille | dryade animale, cerf à ramure fleurie, dragonnet de lianes | arrosoir animé, sécateur vivant, pot de terre cuite sur pattes | champignon ambulant, bourgeon flottant, cactus vivant |
| **EARTH** | blaireau fouisseur, sanglier cuirassé, pangolin | dinosaure cuirassé, golem-bête, tortue-montagne | pelle animée, brouette vivante, marteau-tailleur sur pattes | amas de galets, totem de pierre, cristal de géode |
| **METAL** | hérisson à piquants d'acier, crabe à pinces d'acier, oiseau à plumage de tôle | dragon d'acier, griffon blindé, mante-lame | automate à engrenages, boîte à outils animée, clé à molette vivante | noyau magnétique, lingot vivant, aimant à âme |

Comme aujourd'hui, tout archétype hors de la case imposée est interdit. Le typage `Record<CardType, Record<CreatureFamily, string[]>>` fait échouer la compilation si un 7ᵉ élément ou une 5ᵉ famille est ajouté sans peupler les cases correspondantes.

### 6.3 `buildStyleSuffix(stage, register, family)`

`STYLE_SUFFIX` (constante) devient une fonction. Trois blocs, dans cet ordre :

**Socle invariant**, appliqué à tous les stades et registres :

```
single creature, full body, three-quarter view, standing, facing the viewer,
bold readable silhouette filling the frame, no thin fragile appendages,
limited palette of two dominant colors plus one saturated accent,
one signature feature the creature carries,
thick uniform dark outline, flat cel shading with two shadow tones,
plain flat background contrasting with the creature, no scenery,
trading card creature art, generous headroom above the head,
subject never touching the frame edges
```

Les clauses de marge (« generous headroom », « never touching the frame edges ») sont conservées telles quelles : ce sont les filets de sécurité contre les têtes coupées documentés dans `app/api/generate/CLAUDE.md`.

**Clause registre × stade**, neuf combinaisons :

| Registre | base | nv1 | nv2 |
|---|---|---|---|
| **mignon** | `oversized head larger than the torso, huge wide-set eyes placed low, glossy black eyes with a single highlight, open smiling mouth without teeth, short thick limbs, rounded compact body` | `head slightly smaller than the torso, narrower eyes with a visible iris, small fangs, longer limbs, alert posture` | `head much smaller than the body, powerful build, confident stance, still friendly expression` |
| **brut** | `coarse lumpy body, small narrowed eyes under a heavy brow, crooked frowning mouth, grimy uneven texture, squat build` | `bulkier and rougher, chipped scarred surfaces, bared teeth` | `massive and menacing, open jaw with bared fangs, spikes and jagged edges` |
| **noble** | `no facial expression, a single large central eye or glowing core instead of a face, faceted geometric body, strict bilateral symmetry, compact mass` | `more facets and segments, additional identical units, sharper geometry` | `monumental layered armored geometry, radiant core` |

**Clause d'escalade par famille**, ajoutée aux stades nv1 et nv2 uniquement :

| Famille | Clause |
|---|---|
| animal réel, animal fantastique | `a new large appendage breaking the outline` |
| objet-mécanique | `additional identical modules fused to the body` |
| minéral-élémental | `hardened geometry, layered plates and spikes` |

### 6.4 `creature_identity`

Nouveau champ de `RESPONSE_SCHEMA`, **requis**, validé par `validateGeneratedCard`. Une phrase en anglais nommant les invariants de la créature : silhouette, marquages, palette, appendice signature. Le LLM l'écrit **une seule fois**.

`lib/card-creation.ts` la **fusionne en code** dans les trois colonnes à l'insert : `image_prompt_base = creature_identity + ', ' + prompt_base`, idem nv1 et nv2. Le fil conducteur passe d'une consigne — qui casse — à une concaténation — qui ne peut pas casser.

`creature_identity` **n'est pas une colonne de `cards`** : elle est retirée de l'objet avant l'insert, exactement comme `quests[].steps` (voir `app/api/generate/CLAUDE.md`). La laisser dans le spread ferait échouer l'insert (`column "creature_identity" does not exist`). Elle vit donc dans le type d'échange `GeneratedCard`, jamais dans le type `Card`.

Conséquences voulues :

- **Aucune colonne dédiée pour l'identité**, donc aucun cas `null` à traiter pour les cartes antérieures.
- **`regenerateCardImage` reste cohérent par construction.** Il relit `image_prompt_${stage}` (`lib/actions.ts`), une colonne désormais déjà complète.
- **Une carte déjà générée garde son identité** même si la charte est révisée plus tard. Un projet en cours ne doit pas changer de créature parce qu'on a retouché un prompt.

Les règles d'omission par palier de #89 (nv1 à 4 quêtes, nv2 à 10) et de cohérence de triplet de #92 restent inchangées. `creature_identity` est hors triplet : elle est toujours requise, quel que soit le nombre de quêtes.

### 6.5 `buildPrompt`

Reçoit désormais `element` (déjà le cas depuis #131), `family`, les 3 archétypes de la case, et `register`. Le registre est transmis au LLM parce qu'il conditionne le contenu de `creature_identity` : une identité de registre brut nomme des surfaces grossières, une identité de registre noble nomme des facettes.

L'escalade **narrative** (ornements, armure, aura, cicatrices) reste au LLM, qui la rattache au projet. Le curseur **physique** (proportions, yeux, posture, masse) est en code. Séparation à ne pas mélanger.

### 6.6 Budget de tokens

Plafond dur **500 tokens** pour l'ensemble `creature_identity` + `image_prompt_stage` + suffixe, cible ~300.

| Bloc | Caractères estimés |
|---|---|
| Socle invariant | ~480 |
| Clause registre × stade | ~200 |
| Clause d'escalade | ~80 |
| `creature_identity` | ~200 |
| `image_prompt_stage` | ~200 |
| **Total** | **~1 160 (~290 tokens)** |

Deux contraintes de provider à respecter :

- Cloudflare applique `prompt.slice(0, 2048)` — une troncature mangerait la **fin**, donc le suffixe.
- **`FLUX.1-schnell` (provider Hugging Face) plafonne T5 à 256 tokens par défaut.** Au-delà, la fin du prompt peut être silencieusement ignorée, sans erreur ni avertissement.

D'où la règle d'ordre : **les clauses sont ordonnées par importance décroissante**, pour que ce qui tombe en cas de troncature soit le moins critique. Dans le socle, silhouette et palette passent avant le rendu et le fond. Le budget est vérifié par une assertion de test, pas affirmé.

### 6.7 Surcharge utilisateur

Deux nouveaux champs optionnels dans « Options avancées » de l'Atelier — `famille` et `registre` — sur le pattern établi par #20 : validation dans `app/api/generate/route.ts` **avant** tout appel LLM (400 sur valeur hors domaine), forçage écrasant le tirage par hash. Champ vide → tirage. Le parcours nominal titre + catégorie reste inchangé.

**Une migration est nécessaire — pour la surcharge, pas pour l'identité.** `regenerateCard` (`lib/actions.ts`) rejoue une carte à partir de ses colonnes `origin_*` : sans persistance, régénérer une carte dont l'utilisateur avait forcé la famille produirait une autre créature. La surcharge suit donc le même chemin que `origin_rarity_override` / `origin_duration_hours` / `origin_comment` (#20) : deux colonnes `text` nullables sur `cards`, `origin_creature_family` et `origin_creature_register`, avec contrainte `check` sur le domaine.

`null` y signifie « valeur tirée en code », re-dérivable à tout moment depuis `origin_title` et `type` — donc aucun backfill, les cartes existantes restent valides telles quelles. Ces colonnes servent aussi à `regenerateCardImage`, qui a besoin du registre pour recomposer le suffixe de style au retry manuel.

### 6.8 Observabilité

`console.log` structuré côté serveur dans `/api/generate` : élément, famille tirée ou forcée, registre tiré ou forcé, archétype retenu par le LLM. Même nature que les diagnostics `[gemini]` et `[image-gen]` existants.

Pas de colonne en base : famille et registre sont **re-dérivables** à tout moment depuis `(titre, élément)`, une colonne ne stockerait qu'un cache. La preuve de non-convergence vient d'un **test unitaire de distribution** sur environ 1 000 titres synthétiques, pas d'une télémétrie à trois mois.

---

## 7. Nouvelles règles métier

À ajouter à `SPECS_FONCTIONNELLES.md` à la suite de RG-14.

- **RG-15** — La charte de design universelle (silhouette, palette, vue, rendu, fond) est appliquée en code par `buildStyleSuffix`, jamais déléguée au LLM.
- **RG-16** — La famille et le registre de la créature sont tirés en code par hash stable de `(titre, élément)`, surchargeables par l'utilisateur via « Options avancées ». Le LLM choisit uniquement l'archétype dans la case imposée.
- **RG-17** — L'identité de créature (`creature_identity`) est générée une seule fois et fusionnée en code aux trois prompts de stade. Une carte conserve son identité pour toute sa vie.
- **RG-18** — Le curseur base → nv2 est **relatif au registre** : trois courbes distinctes, pas une progression unique du mignon vers l'imposant.

---

## 8. Validation

**Bloquante avant merge.** Un changement de prompt n'a aucun test automatisable qui prouve qu'il est meilleur : la CI valide la mécanique, pas le résultat visuel, qui est tout l'objet de l'issue.

Planche de comparaison avant/après : 6 titres de projet × 3 stades × 2 versions de prompt = **36 images**, générées en local avec `IMAGE_PROVIDER=cloudflare` (quota le plus large, préserve Hugging Face et Pollinations).

Les 6 titres sont choisis **après** avoir fait tourner le hash, de façon à couvrir 6 couples (famille, registre) distincts — un tirage malchanceux donnerait sinon six fois « animal réel / mignon » et la planche ne prouverait rien.

Verdict **humain**. La charte prétend produire des créatures attachantes ; c'est un jugement humain, pas une métrique. Les métriques de la § 3 (couleurs dominantes, remplissage, saturation) servent de contrôle secondaire sur les images générées.

`GENERATE_MOCK_MODE` est inutilisable ici : il sert des fixtures et ne génère aucune image.

Couverture automatisée attendue : déterminisme et distribution des deux tirages, forçage écrasant le tirage, validation 400 des deux nouveaux champs, `creature_identity` requise, fusion effective dans les trois colonnes, budget de tokens sous le plafond, signature de `generateCardImage`, non-régression des règles d'omission #89 et de triplet #92.

---

## 9. Hors périmètre

- Changer de provider d'image ou passer sur un modèle payant — traité et clos en #114.
- Toucher au cadrage et au crop `sharp` (`normalizeToCardArt`, ratio d'`artZone`) — sujet distinct, déjà stabilisé.
- Réintroduire un 4ᵉ stade ou une image « shiny » — RG-04a et #53 : Shiny reste un habillage CSS de rareté.
- Backfill des cartes existantes. Leur curseur de stade se corrige naturellement au prochain retry manuel, puisque `buildStyleSuffix` est appliqué à la génération, pas stocké.

---

## 10. Décisions écartées

| Option | Raison du rejet |
|---|---|
| Rallonger les listes plates de 5 à 10 archétypes | Ne corrige pas la convergence : le modèle a un favori dans une liste plate, quelle que soit sa longueur. |
| Laisser le LLM choisir la famille ou le registre | C'est le choix qu'on lui a laissé en #131 : trois insectes sur quatre. |
| Hybride « le code tire, le LLM peut passer outre si le thème le commande » | Pas une règle testable. En pratique le modèle passerait outre systématiquement ou jamais. |
| Moduler la charte par la **rareté** | L'habillage holo et holo-suprême (#53) porte déjà ce signal. Charger aussi la rareté rendrait les LR systématiquement peu attachantes, alors qu'une LR est la carte qu'on veut regarder. |
| Colonne `creature_identity` en base | Migration et cas `null` legacy pour un seul bénéfice — re-dériver les prompts a posteriori — dont on n'a pas besoin, et qu'on ne veut même pas (§ 6.4). |
| Colonne stockant la famille **tirée**, pour l'observabilité | Re-dérivable par hash depuis `origin_title` et `type` : la colonne ne stockerait qu'un cache. À ne pas confondre avec `origin_creature_family` (§ 6.7), qui stocke une **surcharge utilisateur** — celle-là n'est dérivable de rien et doit donc être persistée. |
| Fermer certaines cases du produit croisé famille × élément | Réduire le nombre de familles atteignables recrée un favori. Une case faible se peuple mieux, elle ne se ferme pas. |
| Deux registres au lieu de trois | Stari et Racaillou sont tous deux non mignons et n'ont rien en commun visuellement. |
| Analyser les sprites in-game 64 × 64 | Mesure des contraintes matérielles GBA, pas des principes transposables à un modèle de diffusion. |
| Mécanisme d'escalade par lissage (Porygon → Porygon2) | Contre-exemple isolé dans l'échantillon. |
| Committer le harnais d'analyse dans `scripts/` | Analyse ponctuelle, pas un outil de build. La spec suffit à la rejouer. |

---

## Annexe — échantillon retenu

Format : nom français, n° de dex, famille attribuée.

**FIRE** — Salamèche 4, Reptincel 5, Dracaufeu 6 (animal fantastique) · Goupix 37, Feunard 38 (animal fantastique) · Caninos 58 (animal réel), Arcanin 59 (animal fantastique) · Ponyta 77, Galopa 78 (animal fantastique) · Limagma 218, Volcaropod 219 (minéral) · Poussifeu 255, Galifeu 256 (animal réel), Braségali 257 (animal fantastique) · Chamallot 322 (animal réel), Camérupt 323 (minéral) · Chartor 324 (objet) · Magmar 126, Magby 240 (minéral) · Sulfura 146 (animal fantastique)

**WATER** — Carapuce 7, Carabaffe 8 (animal réel), Tortank 9 (animal fantastique) · Ptitard 60, Têtarte 61 (animal réel), Tartard 62, Tarpaud 186 (animal fantastique) · Stari 120, Staross 121 (minéral) · Kokiyas 90, Crustabri 91 (objet) · Magicarpe 129 (animal réel), Léviator 130 (animal fantastique) · Amonita 138, Amonistar 139 (minéral) · Tentacool 72, Tentacruel 73 (minéral) · Corayon 222 (minéral) · Lokhlass 131, Kyogre 382 (animal fantastique)

**LIGHTNING** — Pichu 172, Pikachu 25 (animal réel), Raichu 26 (animal fantastique) · Magnéti 81, Magnéton 82 (objet) · Voltorbe 100, Électrode 101 (objet) · Élekid 239, Élektek 125 (animal fantastique) · Voltali 135, Électhor 145 (animal fantastique) · Loupio 170, Lanturn 171 (animal réel) · Wattouat 179, Lainergie 180 (animal réel), Pharamp 181 (animal fantastique) · Raikou 243 (animal fantastique) · Dynavolt 309, Élecsprint 310, Posipi 311 (animal réel)

**PLANT** — Bulbizarre 1, Herbizarre 2 (animal réel), Florizarre 3 (animal fantastique) · Arcko 252, Massko 253 (animal réel), Jungko 254 (animal fantastique) · Granivol 187, Floravol 188, Cotovol 189 (minéral) · Noeunoeuf 102, Noadkoko 103 (objet) · Cacnea 331, Cacturne 332 (minéral) · Tournegrin 191, Héliatronc 192 (minéral) · Balignon 285, Chapignon 286 (minéral) · Saquedeneu 114, Rosélia 315 (minéral) · Tropius 357 (animal fantastique)

**EARTH** — Racaillou 74, Gravalanch 75, Grolem 76 (minéral) · Onix 95, Steelix 208 (minéral) · Sabelette 27, Sablaireau 28 (animal réel) · Taupiqueur 50, Triopikeur 51 (animal réel) · Osselait 104, Ossatueur 105 (animal fantastique) · Rhinocorne 111 (animal réel), Rhinoféros 112 (animal fantastique) · Embrylex 246, Ymphect 247, Tyranocif 248 (animal fantastique) · Séléroc 337, Solaroc 338 (minéral) · Tarinor 299 (minéral) · Simularbre 185 (objet)

**METAL** — Magnéti 81, Magnéton 82 (objet) · Voltorbe 100, Électrode 101 (objet) · Métamorph 132 (minéral) · Porygon 137, Porygon2 233 (objet) · Foretress 205 (objet) · Steelix 208 (minéral) · Cizayox 212, Airmure 227, Mysdibule 303 (animal fantastique) · Galekid 304, Galegon 305, Galeking 306 (animal fantastique) · Terhal 374, Métang 375, Métalosse 376 (objet) · Registeel 379 (objet) · Jirachi 385 (minéral)
