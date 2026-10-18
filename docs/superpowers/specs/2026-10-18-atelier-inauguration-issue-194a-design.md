# Atelier : inauguration de la carte — issue #194, PR a et b

> Statut : en validation · 2026-10-18 · branche `feat/atelier-reveal-194`
> Issue : #194 « Atelier : forge puis inauguration » (suivi #199, audit #152, repères G17-G18)

## 1. Intention

Le reveal actuel est une attente imposée de 13 s ponctuée de boutades de dev, un squelette gris, un bandeau arcade « SUPER RARE ! » (même pour une SR) et un flip avec tremblement. Il ne raconte rien et contredit l'identité « atrium romain » posée par #185 et #153/#215 (la carte est un objet physique précieux).

Objectif des PR a et b : remplacer ce reveal par une **inauguration**, un rituel sobre dosé par rareté, et retirer ce qui le plombe aujourd'hui (attente artificielle, boutades, bandeau, palette néon, carte dévoilée sans créature).

La forme visuelle de l'inauguration **n'est pas décidée ici** : elle sortira d'un **concours d'artistes** (§5), précédé d'un brief de recherche sur les reveals des gachas les plus rentables. Ce document fixe tout le reste : le périmètre, le chantier technique, les règles imposées aux artistes et le déroulé du concours.

## 2. Découpage de #194

Ce document couvre les PR a et b ; la PR c aura son propre design.

- **PR a, technique (§4)** : l'écriture des illustrations stade par stade et l'attente de l'illustration de base ; la séparation données / scène ; les gestes ; le bug de saisie perdue ; la suppression de `BANNER_AT_MS`, de `reveal-messages.ts`, du bandeau de rareté, de la palette néon et du halo littéral ; le banc `/dev/reveal-lab`. Mergée dès qu'elle est prête, avec une **mise en scène provisoire minimale** (fondu) qui vit en prod jusqu'à la PR b.
- **PR b, inauguration (§5)** : la mise en scène du gagnant du concours (scène d'attente, dévoilement dosé par rareté, état final, version courte, équivalent `prefers-reduced-motion`), intégrée dans la scène et le banc. Si aucun finaliste ne convainc, un tour de concours supplémentaire avec les retours du propriétaire, plutôt que de garder le fondu seul.
- **PR c, forge (plus tard)** : le formulaire en établi, le type annoncé dès le choix de la catégorie, les indices au fil de l'eau (type, rareté forcée, puis nom, PV et lore), le cadrage d'un éventuel streaming de `/api/generate`. La PR c ferme #194.
- Suivi : les PR a et b s'intitulent « #194, PR a » et « #194, PR b » et portent `Refs #194` (pas `Closes`). Au merge, cocher dans #194 les tâches couvertes.

## 3. Décisions actées (grilling du 2026-10-18)

| # | Sujet | Décision |
|---|-------|----------|
| Q1, Q26 | Périmètre | Forge et indices à part (PR c). Le reste en deux PR : technique d'abord (PR a, mergée avec un fondu provisoire), inauguration ensuite (PR b) |
| Q5 | Banc | `/dev/reveal-lab`, sur le modèle de `/dev/card-lab`, sans Supabase ni quota ; la génération réelle sur la preview reste le critère d'acceptation |
| Q6 | Son | Aucun |
| Q7 | Direction visuelle | Concours d'artistes, jugé sur prototypes jouables |
| Q8 | Illustration | Écriture stade par stade côté serveur ; le reveal attend l'illustration de base, avec un plafond de 45 s, puis dévoile avec le repli RG-10 |
| Q9 | Gestes | Pendant l'attente, « Passer » mène à la salle de destination. Pendant l'inauguration, clic, tape ou Échap sautent à l'état final (carte dévoilée et éclairée, « Continuer »). Avec `prefers-reduced-motion`, fondu enchaîné court vers ce même état final, sans mouvement |
| Q12 | Échec | L'overlay se ferme, le formulaire revient avec toute la saisie (options avancées comprises) et le message d'erreur. Le délai artificiel avant l'erreur (`stepEndAtRef`) disparaît |
| Q13 | Couleurs | `neonTypeColor`, `NEON_MIX_PERCENT` et `HALO_COLOR` sont supprimés. Toute couleur vient des jetons existants (`type-*`, `card-*`, `scrim`, `on-scrim`). Une nouvelle teinte (lumière de spot…) devient un jeton fixe dans `globals.css`, ne s'inverse jamais avec le thème, et passe le test de contraste si elle porte du texte |
| Q14 | Socle | Pas de socle dans le reveal pour l'instant (la session #190 crée les socles de l'Exposition ; on évite le doublon et les conflits) |
| Q16 | Lieu du concours | Banc autonome hors de l'app (HTML/CSS/JS, DOM réel de `CardBase`/`CardBack` figé, comme pour #215) ; le gagnant est intégré ensuite |
| Q17 | Format | 3 artistes Opus × 3 itérations, DA Sonnet jugeant sur planches de mouvement, en workflow multi-agents, avec les consignes d'économie de #215 |
| Q18 | Pistes | Proposées : 1 drap et spots, 2 lumière seule, 3 libre ; **à confirmer ou modifier après lecture du brief de recherche** |
| Q19 | Brief | Couvre l'attente, l'inauguration et l'état final, plus la version courte et `prefers-reduced-motion` (contraintes au §5.3) |
| Q20 | Assets | 12 appels Cloudflare au plus pour tout le concours, détourage BiRefNet local si besoin |
| Q21 | Jugement | Artefact privé où chaque finaliste est jouable (boutons par rareté, rejouer, version courte, reduced motion), avec planches et avis du DA ; combinaisons permises |
| Q22-Q24 | Recherche | Agent Sonnet : top 10 des gachas par revenus 2026 (sources citées, Reddit compris), grille d'analyse des reveals, synthèse, « Transposable à Atrium », « Mécaniques de manipulation ». Livrable : `docs/research/2026-10-18-gacha-reveals.md`, commité, transmis aux artistes |

**Tranchés pendant le concours** (pas avant) : la présence et le contenu d'un cartel après le dévoilement (Q10) ; les durées par rareté et le principe du dosage (Q11) ; l'ambiance de la scène d'attente et la méthode de rendu (anciennes Q2-Q4, volontairement laissées aux artistes).

## 4. Chantier technique (indépendant du design)

PR a, menée pendant la recherche et le concours. À la fin de ce chantier, le reveal fonctionne avec une mise en scène **provisoire minimale** (fondu de la carte, sobre, sans arcade), mergée en prod, puis remplacée par celle du gagnant en PR b. Les tests e2e et la doc sont réécrits pour ce fondu en PR a, puis ajustés en PR b.

### 4.1 Illustrations écrites stade par stade

Aujourd'hui, `scheduleCardImages` (`lib/card-creation.ts`) attend `generateAndStoreCardImages` (`lib/image-storage.ts`), qui lance les 3 stades en parallèle mais n'écrit qu'**un seul** `update` à la fin du plus lent. `image_url_base` n'apparaît donc qu'après le stade le plus lent et son détourage.

Changement : chaque stade écrit **son** `update` dès qu'il est prêt, `image_url_<stade>` et `cutout_url_<stade>` ensemble (invariant #188). `renderAndStoreStageImage` (`lib/stage-image.ts`) fait déjà exactement cela pour un stade ; `scheduleCardImages` lance les 3 en parallèle (`Promise.allSettled`) à travers lui. `generateAndStoreCardImages` disparaît s'il n'a plus d'appelant (le builder vérifie scripts et tests). Les échecs restent best-effort et loggés (RG-10) ; la carte n'est jamais supprimée. `replaceCardContent` passe par le même `scheduleCardImages` et en profite.

### 4.2 Attente de l'illustration de base

- `useCardImagePoll` : `ready` reste « `image_url_base` non nul ou plafond atteint ». Le plafond passe de 25 s à **45 s** pour le reveal, **compté à partir du moment où `cardId` est connu** (comme aujourd'hui : le temps du LLM est déjà de l'attente, l'illustration a ses propres 45 s). Le builder choisit entre une option du hook et un changement de la constante, en vérifiant `PendingCardArt` (Exposition), qui consomme le même hook.
- *Décision de l'auteur* : « prête » veut dire **chargée et décodée dans le navigateur**, pas seulement « URL non nulle ». Dès que l'URL arrive, le conteneur précharge les images que la carte affichera au stade de base (détourage et décor de type, ou illustration brute) et attend leur décodage (`img.decode()`), dans le même plafond de 45 s. Un échec de chargement compte comme « prête » : `CardBase` gère déjà le repli (`onError`).
- Le dévoilement part quand la carte existe **et** que l'illustration est prête. Sans illustration au plafond, la carte est dévoilée avec le repli RG-10 existant (`CardBase` sans image).

### 4.3 Séparer les données de la mise en scène

`RevealOverlay` mélange aujourd'hui fetch, polling, minuteurs et rendu. Il est scindé en :

- un **conteneur** (`RevealOverlay`) : reçoit la promesse de `/api/generate`, poll la carte, expose une phase (`waiting` → `unveiling` → `revealed`), gère « Passer », « Continuer », Échap et les erreurs ;
- une **scène** présentationnelle, sans Supabase ni minuteur réseau, pilotée par des props (carte ou `null`, illustration prête ou non, rareté, phase, mouvement réduit forcé ou non). C'est elle que le banc rejoue et que le gagnant du concours habille.

Le nom exact des composants et des props est laissé au builder.

### 4.4 Gestes, focus et accessibilité

- « Passer » est visible dès que `cardId` est connu (comme aujourd'hui) et mène à `/exposition` ou `/reserve` selon le statut.
- *Décision de l'auteur* : pendant l'attente, Échap vaut « Passer » dès que `cardId` est connu, et **n'a aucun effet avant** (rien vers quoi naviguer ; pas d'annulation, la carte serait créée de toute façon).
- Pendant l'inauguration, un clic ou une tape n'importe où dans l'overlay, ou Échap, sautent à l'état final. Échap à l'état final = « Continuer ». Le dialogue garde `closeOnBackdrop={false}` : le saut est géré par la scène, pas par le voile.
- Focus : « Passer » dès qu'il apparaît, puis « Continuer » à l'état final (comme aujourd'hui).
- Lecteurs d'écran : une annonce d'attente polie (`role="status"`), puis le nom accessible de la carte (`aria-label` de `CardBase`) quand elle est dévoilée. La carte reste `aria-hidden` tant qu'elle est cachée.
- `prefers-reduced-motion` : fondu enchaîné court vers l'état final, aucun mouvement. Le banc permet de le forcer.

### 4.5 Échec de génération sans perte de saisie

`AtelierForm` démonte aujourd'hui le formulaire non contrôlé quand l'overlay s'ouvre, donc tout revient vide en cas d'échec. Correctif : le formulaire reste monté, masqué (et inerte) sous l'overlay. En cas d'erreur, l'overlay se ferme, le formulaire réapparaît avec sa saisie et le message d'erreur. Plus aucune attente avant l'erreur.

### 4.6 Suppressions

`reveal-messages.ts` et son test ; `BANNER_AT_MS`, `MESSAGE_STEP_*`, `SKELETON_AT_MS`, `FLIP_MS` s'ils ne servent plus ; `RARITY_BANNER_LABEL` et le bandeau ; `neonTypeColor`, `NEON_MIX_PERCENT`, `HALO_COLOR`, `SHAKE_AMPLITUDE_PX` et `revealShake` ; l'aura en `box-shadow` et sa respiration, si la scène gagnante ne les reprend pas. Les tests qui figent ces éléments sont supprimés ou réécrits (`RevealOverlay.test.tsx`, `RevealOverlay.module.css.test.ts`, `reveal-messages.test.ts`, `e2e/reveal-overlay.spec.ts`, le test « classes importées par RevealOverlay » de `CardBase.module.css.test.ts`). `e2e/smoke.spec.ts` garde son `skipReveal` par le bouton « Passer ».

### 4.7 Banc `/dev/reveal-lab`

`app/dev/reveal-lab/page.tsx` (garde `NODE_ENV === 'production'` → `notFound()`, derrière le middleware d'auth comme `/dev/card-lab`) et un client sous `components/dev/`. Cartes construites en mémoire (fixtures et images de `public/dev/card-lab/`). Contrôles : rareté, type, illustration (détourée, brute, aucune), latence simulée des données et de l'illustration (dont « plafond atteint »), rejouer, version courte, mouvement réduit forcé, largeur (390 px, desktop). Il rejoue la **scène** (§4.3), jamais le conteneur.

### 4.8 Documentation à tenir à jour

`CLAUDE.md` racine (entrée `/dev/reveal-lab`, à côté de card-lab), `components/card/CLAUDE.md` (mentions de `RevealOverlay`, holo `demo` du reveal), `DESIGN.md` (§ reveal et aura, halo du reveal en §2), `lib/CLAUDE.md` (écriture stade par stade), `app/api/generate/CLAUDE.md` (le mock passe *après* la résolution catégorie → élément : la doc dit « avant », à corriger).

## 5. Concours d'artistes

### 5.1 Déroulé

1. **Recherche** (en cours, agent Sonnet) → `docs/research/2026-10-18-gacha-reveals.md`.
2. **Arbitrage** avec le propriétaire : confirmer ou modifier les pistes imposées (Q18), à la lumière du brief.
3. **Banc autonome** : DOM réel de `CardBase` et `CardBack` figé (une carte par rareté, plusieurs types), CSS sans hash, sur le modèle du banc de #215 (attention aux collisions de classes une fois les hash retirés ; les prototypes de #215 sont dans `docs/superpowers/prototypes/215-famille-niches/` du checkout principal, non commités). Planche de mouvement : bandes d'images à intervalles réguliers, par rareté. *Décision de l'auteur* : le banc et les essais des artistes sont jetables (dossier de la session) ; seul le prototype gagnant est copié dans `docs/superpowers/prototypes/194-inauguration/`, non commité, comme pour #215.
   Le concours est **orchestré hors du plan d'implémentation** (workflow multi-agents piloté par la session) ; le plan couvre le §4, puis l'intégration du gagnant.
4. **Workflow** : 3 artistes Opus × 3 itérations, un DA Sonnet. Artistes et DA peuvent s'appuyer sur le plugin `impeccable` (skill `impeccable:impeccable` : animate, critique, polish…) quand c'est utile. Consignes d'économie : ne pas relire intégralement le rapport ni le CSS, 3 planches au plus par tour.
5. **Artefact de jugement** : chaque finaliste jouable, planches, avis du DA. Le propriétaire choisit, combinaisons permises.
6. **Intégration** du gagnant dans la scène (§4.3) et dans le banc (PR b, nouvelle branche depuis `main` une fois la PR a mergée), puis contrôle sur une génération réelle (preview, quota LLM).

### 5.2 Ce que chaque artiste livre

- La **scène d'attente** : souvent de 10 à 90 s, mais jusqu'à environ 5 min au pire (budget LLM de 270 s, puis jusqu'à 45 s pour l'illustration), en boucle qui ne lasse pas, qui ne se fige pas si les données tardent. Elle peut changer d'état quand la carte existe mais que l'illustration n'est pas encore prête.
- L'**inauguration**, dosée par rareté SR → LR, avec ses durées.
- L'**état final**, avec sa proposition de cartel (ou son absence, argumentée).
- La **version courte** (saut à l'état final) et l'équivalent **`prefers-reduced-motion`**.
- Rendu en 390 px et en desktop.

### 5.3 Contraintes imposées

- Animation de `transform` et `opacity` uniquement ; jamais `filter`, `mix-blend-mode`, `box-shadow` ou flou animés (leçons du reveal actuel et de #186).
- Couleurs : jetons uniquement (§3, Q13), voile `scrim`, la pénombre ne suit pas le thème.
- Ni socle, ni son, ni registre arcade (texte géant, tremblement d'écran, bandeau « RARE ! »).
- Aucune modification de `CardBase` ni `CardBack` : la carte est un objet fini qu'on met en scène.
- Matière et lumière : simuler la lumière ou geler ; jamais de copies décalées ni d'ombrage dessiné à la main (retour #153 et #215).
- Pas de dépendance nouvelle (pas de WebGL ni de lib d'animation) sauf accord explicite du propriétaire.
- Assets : 12 appels Cloudflare au plus pour tout le concours, BiRefNet local.

## 6. Non-objectifs et anti-objectifs

**Non-objectifs (PR b ou plus tard)** : forge et établi, type annoncé dès la catégorie, indices au fil de l'eau, streaming de `/api/generate`, socle, transport de la carte vers sa salle, son.

**Échec même si ça marche** : une attente artificielle réintroduite ; un effet de matière bricolé qui fait clipart ; un registre arcade ; une carte dévoilée sans sa créature alors que l'illustration arrivait quelques secondes plus tard ; une couleur littérale hors jetons ; une animation infinie qui tourne encore une fois la carte posée ; un reveal pénible à la dixième génération faute de version courte.

## 7. Laissé au builder

Noms des composants, props et fichiers de la scène et du banc ; option ou constante pour le plafond de 45 s ; mise en scène provisoire minimale avant l'intégration du gagnant ; structure des nouveaux tests (logique de phases testable sans navigateur) ; suppression ou conservation de `generateAndStoreCardImages`.
