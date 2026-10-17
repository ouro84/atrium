# Cartes : holo dynamique (issue #153, PR b) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Réécrire le holo des cartes sur le nouveau gabarit (PR a) : ressort maison lié au pointeur, variables dérivées, 3 à 5 couches par rareté dont certaines en sens opposés, textures procédurales utilisées en luminance dans les fusions, démonstration unique de ~3 s, texte au-dessus des effets, aucune boucle infinie en grille.

**Architecture:** Un module pur (`lib/holo-motion.ts` : ressort, variables dérivées, trajectoire de démonstration) et un hook client (`components/card/useHoloMotion.ts`) écrivent des variables CSS (`--px --py --bx --by --fc --op --rx --ry`) sur l'`article` de la carte. `CardBase` reçoit une prop `holo` (`static` | `demo` | `demo-repeat` | `interactive`) qui remplace `richEffects`. Le CSS des calques `.shine`/`.glare`/`.frameGlint` (réservés vides par la PR a) transpose la maquette. `HoloTilt` et `react-parallax-tilt` disparaissent.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, CSS Modules (mix-blend-mode, background-blend-mode, container queries), sharp (textures), Vitest (fake timers + `requestAnimationFrame`), Playwright (CI seulement).

**Spec:** issue #153 (section « Holo : technique conservée, application refaite » et critères) · maquette v3 : `C:\Users\Arnaud\AppData\Local\Temp\claude\C--Users-Arnaud-Documents-Claude-Projects-Atrium\4af68a33-dde6-411a-a6e3-7483c4d8b07d\scratchpad\maquette\cartes.html` — CSS lignes 127-129 (`.glare`), 168-189 (SR glare, SSR `.shine`), 206-234 (UR `.shine`, `.shine::after`, `.frameglint`), 250-270 (LR `.shine`, `.shine::after`, `.glare`, `prefers-reduced-motion`) ; JS lignes 431-476 (classe `Spring`, `apply()`, démonstration de Lissajous) · textures de référence `…\scratchpad\maquette\tex\{etch,hatch,stars}.png` · script source des textures : commentaire n°1 de #153 (`gh issue view 153 --json comments -q '.comments[0].body'`, blocs 3, 8 et 9) · plan de la PR a (`docs/superpowers/plans/2026-10-17-cartes-gabarit-matieres-issue-153a.md`, section Interfaces de la Task 3 : contrat DOM).

**Prérequis :** la PR a est mergée sur `main` ; brancher depuis `main` à jour.

**Décisions prises avant le plan (grilling validé par l'utilisateur le 2026-10-17) :**
- **Ressort maison**, pointer events (souris et glisser au doigt). **Pas de gyroscope.** `react-parallax-tilt` et `components/card/HoloTilt.tsx` sont supprimés.
- **Où vit le holo** :
  - **Grille** (Exposition, Réserve, Panthéon, card-lab par défaut) : `holo="static"`. Aucune écoute du pointeur, aucun tilt, aucune animation. Au plus **un** calque de reflet figé à l'opacité de repos pour SSR, UR et LR (`.shine` seul ; `::after` et `.glare` masqués). SR : aucun reflet.
  - **Aperçu de l'inspecteur** : `holo="demo-repeat"` : démonstration de ~3,2 s à l'ouverture, puis une nouvelle démonstration **10 s après la fin** de la précédente. Pas de tilt au pointeur. SSR, UR et LR seulement (SR : rien). Suspendue quand l'onglet est caché, quand le plein écran est ouvert ou quand la carte est retournée ; coupée sous `prefers-reduced-motion` (carte figée à l'opacité de repos).
  - **Plein écran** : `holo="interactive"` : démonstration unique à l'ouverture, puis le reflet suit le pointeur (ressort), retour lent au repos 500 ms après la sortie. Toutes raretés (SR : glare doux seulement).
  - **Reveal de l'Atelier** (`RevealOverlay`) : `holo="demo"` (démonstration unique). L'ancienne animation infinie `revealPointer` disparaît. La refonte du reveal reste à #194.
- **Règle écrite dans `DESIGN.md`** : aucune boucle infinie en grille ; dans l'inspecteur, démonstration répétée toutes les 10 s, suspendue comme ci-dessus.
- Textures **en luminance dans les fusions** (`background-blend-mode`/`mix-blend-mode`), jamais en `mask-image`. Aucun grain.
- **Texte au-dessus des effets** : les calques d'effet ont un `z-index` inférieur à celui des textes (la maquette : effets 1-5, textes 6, emblème 8, glare 10 en `overlay` doux) ; aucun calque coloré ne passe sur le texte, le glare est le seul au-dessus et il est en `overlay`/`soft-light` à faible opacité.

## Global Constraints

- Branche `feat/cartes-153b` depuis `main` à jour ; jamais de commit sur `main`. **Ne pas pousser.**
- Copier ce plan dans le worktree (`docs/superpowers/plans/2026-10-17-cartes-holo-dynamique-issue-153b.md`) et le commiter avec la Task 1. `npm ci` si `node_modules` est absent (et après avoir retiré `react-parallax-tilt`, `npm install` pour mettre à jour `package-lock.json`).
- Commits `type: description courte`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- TypeScript strict, jamais `any`, jamais de `try/catch` vide.
- **Couleurs : jetons uniquement.** Le test textuel de la PR a (`CardBase.module.css.test.ts` : aucun `oklch(`, hex, `rgb`, `white`, `black`, `infinite`, `data-theme`) doit rester vert. Les teintes arc-en-ciel et sombres du holo deviennent des jetons fixes `--color-card-holo-*` dans `app/globals.css` (au plus 14 ; regrouper les arrêts proches de la maquette, l'écart visuel se juge sur capture). Les blancs et noirs de glare : `color-mix(in oklch, var(--color-card-full-ink) N%, transparent)` et `color-mix(in oklch, var(--color-scrim) N%, transparent)`.
- **Aucune animation CSS infinie** dans `CardBase.module.css` ; toute animation holo est pilotée par le hook (rAF), qui ne tourne que pendant une démonstration ou un mouvement du ressort.
- **Ne pas toucher** : le DOM du recto et les matières de la PR a (sauf les calques `.shine`, `.glare`, `.frameGlint`), le dos de carte (PR c, en parallèle : `CardBack`, partie verso de `CardInspector`/`CardFullscreen`), `components/profil/**`.
- Vérifications locales : `npx vitest run <fichier>`, `npm run test:run`, `npm run lint`, `npx tsc --noEmit`, build avec variables factices (`NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=dummy npm run build`). **Pas de Playwright en local.** Aucune écriture en base, aucun appel payant. Ne jamais copier `.env.local` dans le worktree.

## Review Focus

- **Onglet caché pendant la démonstration répétée** : la boucle rAF s'arrête, aucun minuteur ne s'accumule ; au retour, la prochaine démonstration part 10 s plus tard (pas de rafale) → test dans Task 2.
- **Démontage pendant une démonstration** (fermeture de l'inspecteur à mi-parcours) : rAF et minuteurs annulés, aucune écriture sur un élément détaché, aucun warning → test dans Task 2.
- **Swipe de retournement en plein écran** (`CardFullscreen` garde son geste tactile de flip) : un glisser au doigt incline la carte sans bloquer le swipe horizontal rapide qui la retourne → le hook n'appelle jamais `preventDefault` sur `pointermove` et `touch-action: none` n'est posé qu'en mode `interactive` ; vérifié sur capture et dans `CardFullscreen.test.tsx` (le flip au bouton reste testé).
- **`prefers-reduced-motion`** : aucune démonstration, aucun tilt, carte figée à l'opacité de repos dans tous les modes → test dans Task 2.
- **Carte retournée dans l'inspecteur puis remise à l'endroit** : la démonstration reprend 10 s après, jamais pendant que le verso est visible → test dans Task 4.

---

### Task 1: Module pur `lib/holo-motion.ts`

**Files:**
- Create: `lib/holo-motion.ts`, `lib/holo-motion.test.ts`

**Interfaces:**
- Produces :
  - `export type HoloMode = 'static' | 'demo' | 'demo-repeat' | 'interactive'`
  - `export const HOLO = { REST_OPACITY: 0.28, DEMO_MS: 3200, DEMO_DELAY_MS: 600, REPEAT_GAP_MS: 10000, LEAVE_DELAY_MS: 500, FOLLOW: { k: 0.066, d: 0.25 }, RETURN: { k: 0.01, d: 0.06 }, DEMO: { k: 0.08, d: 0.3 } } as const`
  - `export class Spring { constructor(value: number, k: number, d: number); value: number; target: number; velocity: number; k: number; d: number; step(): boolean }` — `step` : `velocity = (velocity + (target - value) * k) * (1 - d); value += velocity;` renvoie `true` tant que `|velocity| > 1e-4 || |target - value| > 1e-4`.
  - `export function holoVars(x: number, y: number, opacity: number): Record<'--px' | '--py' | '--bx' | '--by' | '--fc' | '--op' | '--rx' | '--ry', string>` — `x`, `y` en % (0-100).
  - `export function demoTarget(t: number): { x: number; y: number; op: number }` — `t` ∈ [0, 1].

- [ ] **Step 1 : tests** :

```ts
it('holoVars au centre : pointeur 50 %, parallaxe compressée, aucun tilt', () => {
  expect(holoVars(50, 50, 0.28)).toEqual({ '--px': '50%', '--py': '50%', '--bx': '50%', '--by': '50%', '--fc': '0.000', '--op': '0.280', '--rx': '0.00deg', '--ry': '0.00deg' });
});
it('holoVars dans un coin : tilt ≈ ±14°, distance au centre plafonnée à 1', () => {
  const v = holoVars(100, 0, 1);
  expect(v['--bx']).toBe('63%');
  expect(v['--by']).toBe('33%');
  expect(v['--rx']).toBe('14.29deg');
  expect(v['--ry']).toBe('14.29deg');
  expect(v['--fc']).toBe('1.000');
});
it('demoTarget : part et revient au centre, opacité maximale au milieu', () => {
  expect(demoTarget(0)).toEqual({ x: 50, y: 50, op: 0.25 });
  expect(demoTarget(1).x).toBeCloseTo(50, 5);
  expect(demoTarget(0.5).op).toBeCloseTo(1, 5);
});
it('Spring converge vers sa cible et finit par s’arrêter', () => {
  const s = new Spring(0, HOLO.FOLLOW.k, HOLO.FOLLOW.d);
  s.target = 100;
  let n = 0;
  while (s.step() && n < 10000) n++;
  expect(s.value).toBeCloseTo(100, 2);
  expect(n).toBeLessThan(10000);
});
```

Formules (maquette, `apply()` et démonstration) : `--bx = 37 + x × 0.26 %`, `--by = 33 + y × 0.34 %`, `--fc = min(1, hypot(x−50, y−50) / 50)` à 3 décimales, `--op` à 3 décimales, `--rx = (x−50) / 3.5` deg, `--ry = −(y−50) / 3.5` deg à 2 décimales ; `demoTarget` : `env = sin(πt)`, `x = 50 + 38·env·sin(3πt)`, `y = 50 + 30·env·sin(2πt + 0.6)`, `op = 0.25 + 0.75·env`. Les valeurs `%` de `--px/--py/--bx/--by` sont arrondies à l'entier si elles sont entières, sinon à 2 décimales (aligner les tests sur ce choix s'il diffère, sans changer les formules).

- [ ] **Step 2 : lancer** `npx vitest run lib/holo-motion.test.ts` → FAIL.
- [ ] **Step 3 : implémenter.**
- [ ] **Step 4 : lancer** → PASS.
- [ ] **Step 5 : commit** `feat: moteur de ressort et variables holo (#153)`.

### Task 2: Hook `useHoloMotion`

**Files:**
- Create: `components/card/useHoloMotion.ts`, `components/card/useHoloMotion.test.tsx`

**Interfaces:**
- Consumes: Task 1.
- Produces: `export function useHoloMotion(ref: RefObject<HTMLElement | null>, mode: HoloMode, options?: { paused?: boolean; enabled?: boolean }): { onPointerMove?: PointerEventHandler; onPointerDown?: PointerEventHandler; onPointerUp?: PointerEventHandler; onPointerLeave?: PointerEventHandler; onPointerCancel?: PointerEventHandler }`.
  - `enabled: false` (ex. SR hors `interactive`) ou `mode === 'static'` → ne fait rien, renvoie `{}`.
  - `prefers-reduced-motion` → écrit une fois `holoVars(35, 25, HOLO.REST_OPACITY)` et rien d'autre ; handlers vides. **jsdom n'a pas `matchMedia`** et le projet n'a pas de fichier de setup Vitest : lire la préférence par `const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;` (sinon des dizaines de tests existants de `CardInspector`, `CardFullscreen` et `RevealOverlay` plantent dès que ces composants passent en mode `demo*`/`interactive`).
  - `demo` : une démonstration `DEMO_DELAY_MS` après le montage, puis retour au repos (`REST_OPACITY`, ressort `RETURN`).
  - `demo-repeat` : idem, puis une nouvelle démonstration `REPEAT_GAP_MS` après la fin de la précédente. `paused` ou `document.hidden` → annule la démonstration et le minuteur, ramène au repos ; à la reprise, la prochaine démonstration part `REPEAT_GAP_MS` plus tard.
  - `interactive` : démonstration unique au montage ; `pointermove`/`pointerdown` (avec `setPointerCapture`) annulent la démonstration et fixent la cible (ressort `FOLLOW`, opacité 1) ; `pointerup`/`leave`/`cancel` → après `LEAVE_DELAY_MS`, retour au repos (ressort `RETURN`). Jamais de `preventDefault`.
  - Écriture des variables : `el.style.setProperty` dans une boucle rAF qui s'arrête dès que les trois ressorts sont stables et qu'aucune démonstration ne tourne. Tout est annulé au démontage.

- [ ] **Step 1 : tests** (en tête du fichier `// @vitest-environment jsdom` ; fake timers avec `requestAnimationFrame` : `vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })` ; `matchMedia` mocké par `vi.stubGlobal` dans les tests qui en ont besoin) :
  - **sans `window.matchMedia`** (jsdom brut) : aucun montage ne lève d'exception.
  - `static` : aucune variable posée après 20 s.
  - `demo` : `--op` dépasse 0.9 pendant la démonstration, revient sous 0.3 après ~8 s, aucune nouvelle démonstration à 30 s.
  - `demo-repeat` : deux démonstrations séparées d'au moins 10 s ; `paused: true` → plus aucune démonstration tant que `paused` ; repasser à `false` → la suivante démarre ≥ 10 s plus tard.
  - `document.hidden` (événement `visibilitychange`) → aucune démonstration pendant que l'onglet est caché.
  - démontage pendant une démonstration → `cancelAnimationFrame` appelé, aucune erreur, plus aucun appel à `setProperty` ensuite.
  - `prefers-reduced-motion: reduce` → `--op` = `0.280`, aucune démonstration, handlers sans effet.
  - `interactive` : `pointermove` au coin haut droit → `--rx` tend vers `14.29deg` ; `pointerleave` → retour vers `0.00deg` après le délai.
- [ ] **Step 2 : lancer** `npx vitest run components/card/useHoloMotion.test.tsx` → FAIL.
- [ ] **Step 3 : implémenter.**
- [ ] **Step 4 : lancer** → PASS.
- [ ] **Step 5 : commit** `feat: hook de mouvement holo (démonstration, ressort, pause) (#153)`.

### Task 3: Textures holo et calques CSS

**Files:**
- Modify: `scripts/gen-textures.mjs` (blocs etch, hatch, stars ; en-tête mis à jour)
- Create: `public/textures/etch.png` (1024², `ss: 2`), `public/textures/hatch.png` (512²), `public/textures/stars.png` (1024²)
- Delete: `public/textures/holo/` (3 fichiers), `scripts/dev-mock/generate-holo-textures.mjs`
- Modify: `app/globals.css` (jetons `--color-card-holo-*`), `components/card/CardBase.module.css` (calques), `components/card/CardBase.module.css.test.ts`

**Interfaces:**
- Consumes: classes de la PR a (`.shine`, `.glare`, `.frameGlint`, `rarSR…rarLR`), variables de Task 1.
- Produces: classes de mode posées par `CardBase` sur l'`article` : `holoStatic`, `holoLive` (demo, demo-repeat, interactive), `holoInteractive` (en plus de `holoLive`, pour `touch-action: none` et `cursor: grab`).

- [ ] **Step 1 : textures** — ajouter les blocs 3 (etch, **sortie 1024² au lieu de 1536²** pour le poids), 8 (stars) et 9 (hatch) du script de l'issue, adaptés aux helpers existants ; lancer `node scripts/gen-textures.mjs` deux fois : seuls les trois nouveaux fichiers apparaissent, identiques entre les deux exécutions ; `stone.png`, `wood.png`, `brushed.png` inchangés. Noter les poids dans le rapport.
- [ ] **Step 2 : tests textuels** ajoutés à `CardBase.module.css.test.ts` :

```ts
it('textures holo en luminance dans les fusions, jamais en masque', () => {
  expect(css).not.toMatch(/mask-image:\s*url/);
  expect(css).toMatch(/url\(['"]?\/textures\/etch\.png/);
  expect(css).toMatch(/url\(['"]?\/textures\/hatch\.png/);
  expect(css).toMatch(/url\(['"]?\/textures\/stars\.png/);
  expect(css).not.toMatch(/textures\/holo\//);
});
it('grille statique : en holoStatic, ni ::after de shine ni glare', () => {
  expect(css).toMatch(/\.holoStatic\s+\.glare\s*\{[^}]*display:\s*none/);
  expect(css).toMatch(/\.holoStatic\s+\.shine::after\s*\{[^}]*display:\s*none/);
});
it('texte au-dessus des effets : z-index des textes > z-index de .shine', () => {
  const z = (sel: string) => Number(css.match(new RegExp(`\\${sel}\\s*\\{[^}]*z-index:\\s*(\\d+)`))?.[1]);
  expect(z('.title')).toBeGreaterThan(z('.shine'));
  expect(z('.attacks')).toBeGreaterThan(z('.shine'));
});
```

- [ ] **Step 3 : lancer** `npx vitest run components/card/CardBase.module.css.test.ts` → FAIL.
- [ ] **Step 4 : implémenter** les calques en transposant la maquette (lignes citées dans **Spec**) : valeurs par défaut des variables sur `.card` (`--px: 35%; --py: 25%; --bx: 45%; --by: 42%; --fc: 0.4; --op: 0.28; --rx: 0deg; --ry: 0deg`) ; SR = glare `soft-light` seulement (en `holoLive`) ; SSR = `.shine` hachures sur le **cadre seulement** (la fenêtre est exclue : masque `content-box exclude` sur la zone de la fenêtre, ou `.shine` limité au cadre par `clip-path`) ; UR = `.shine` + `.shine::after` en sens opposés (sunpillar, etch) sur l'illustration, `.frameGlint` en `conic-gradient` qui suit `--px/--py` ; LR = deux champs d'étoiles décalés + `conic-gradient` + glare doré. `opacity` des calques pilotée par `--op` et `--fc` comme dans la maquette. `.holoStatic` : `.shine` seul, à `--op` par défaut, `::after` et `.glare` en `display: none`, `.frameGlint` statique. `.holoInteractive` : `touch-action: none; cursor: grab; user-select: none`. Le tilt 3D n'existe qu'en mode vivant : `.holoLive .face { transform: rotateY(var(--rx)) rotateX(var(--ry)); will-change: transform }` (jamais en `holoStatic`, pour ne pas créer un calque GPU par carte en grille). Retirer les `@property --pointer-x/--pointer-y`. Les regex des tests textuels s'appliquent au CSS **sans commentaires** (variable `css` déjà définie ainsi par la PR a).
- [ ] **Step 5 : lancer** `npx vitest run components/card/` → PASS.
- [ ] **Step 6 : commit** `feat: calques holo par rareté et textures procédurales (#153)`.

### Task 4: `CardBase` en prop `holo`, consommateurs, suppression de `HoloTilt`

**Files:**
- Modify: `components/card/CardBase.tsx`, `components/card/CardBase.test.tsx`
- Modify: `components/card/CardFullscreen.tsx`, `components/card/CardFullscreen.test.tsx`
- Modify: `components/card/CardInspector.tsx` (aperçu recto seulement), `components/card/CardInspector.test.tsx`
- Modify: `components/atelier/RevealOverlay.tsx`, `components/atelier/RevealOverlay.module.css`, `components/atelier/RevealOverlay.test.tsx`
- Modify: `components/dev/CardLabClient.tsx`, `components/dev/CardLabClient.test.tsx`
- Delete: `components/card/HoloTilt.tsx` ; retirer `react-parallax-tilt` de `package.json` (`npm uninstall react-parallax-tilt`)

**Interfaces:**
- Consumes: Tasks 1-3.
- Produces: `CardBaseProps` : `richEffects` **supprimée**, remplacée par `holo?: HoloMode` (défaut `'static'`) et `holoPaused?: boolean`. L'`article` porte `data-holo-paused="true"` quand `holoPaused` est vrai (attribut absent sinon). `--lore-lines` = 2 si `holo !== 'static'`, sinon 3. Le pulse au clic (`.pulse`, `handleClickPulse`) est supprimé. `useHoloMotion(articleRef, holo, { paused: holoPaused, enabled: card.rarity !== 'SR' || holo === 'interactive' })` ; les handlers renvoyés sont posés sur l'`article`.

- [ ] **Step 1 : tests** :
  - `CardBase` : défaut → classe `holoStatic` ; `holo="interactive"` → `holoLive` + `holoInteractive` ; `holo="demo-repeat"` → `holoLive` ; `--lore-lines` = `2` en `demo-repeat`, `3` par défaut ; plus aucune prop `richEffects` (vérifié par `tsc`).
  - `CardFullscreen` : rend `CardBase` avec `holo="interactive"` (classe `holoInteractive` présente) ; plus d'import de `HoloTilt`.
  - `CardInspector` : l'aperçu a `holoLive` ; quand on clique « Retourner la carte », l'aperçu a `data-holo-paused="true"` ; idem quand le plein écran est ouvert (deux `article` coexistent alors : cibler l'aperçu par `within(screen.getByRole('dialog', { name: /^Inspecteur/ }))`).
  - `RevealOverlay` : la carte révélée a `holoLive` ; la classe `revealHolo` n'existe plus.
  - `CardLabClient` : le sélecteur « Holo » (Statique, Démo, Démo répétée, Interactif) change la classe des 24 cartes ; un bouton « Plein écran » par carte ouvre `CardFullscreen` (dialogue « Vue plein écran »).
- [ ] **Step 2 : lancer** les fichiers de test concernés → FAIL.
- [ ] **Step 3 : implémenter.** `RevealOverlay.module.css` : supprimer `.revealHolo`, `@keyframes revealPointer`, son bloc `prefers-reduced-motion` et la règle `.cardFace article:not(...)` (l'`article` n'a plus de bordure depuis la PR a) ; supprimer en conséquence le `describe` de `components/atelier/RevealOverlay.module.css.test.ts:108-119` qui vérifie cette règle ; ne pas toucher au reste du reveal (#194). Nettoyer le commentaire « évite HoloTilt/gyroscope » de `CardFullscreen.test.tsx:21`. `grep -rn "richEffects\|HoloTilt\|react-parallax-tilt\|--holo-interact\|pointer-x" app components lib` → vide.
- [ ] **Step 4 : lancer** `npm run test:run`, `npm run lint`, `npx tsc --noEmit` → verts.
- [ ] **Step 5 : commit** `feat: holo piloté par mode (grille statique, inspecteur, plein écran) (#153)`.

### Task 5: e2e et documentation

**Files:**
- Modify: `e2e/card-rarity-visuals.spec.ts` (le test « aucune animation infinie en grille » de la PR a reste ; ajouter : la carte UR en grille a la classe `holoStatic`)
- Modify: `e2e/reveal-overlay.spec.ts:167-210` (vérifie `borderTopColor` de l'`article` = couleur du type, via la règle supprimée) : réécrire sur le liseré de la fenêtre standard — rareté SR toujours forcée, `article [class*="_win_"]`, `outlineColor` égal à la couleur du type ; et `e2e/card-fullscreen.spec.ts` seulement s'il référence un comportement supprimé (`grep -n "revealHolo\|holo-interact\|richHolo\|HoloTilt" e2e/`)
- Modify: `docs/INVENTAIRE_FONCTIONNEL.md:69` (« HoloTilt (souris + gyroscope) » → ressort maison, pointeur et doigt, sans gyroscope)
- Modify: `DESIGN.md` (§5 « CardInspector rich rendering » réécrit : modes, ressort, démonstration, règle des 10 s, textures en luminance, couches par rareté, aucun grain ; supprimer les mentions de `generate-holo-textures.mjs`, `mask-image`, Shiny Vault, balayages), `components/card/CLAUDE.md` (entrées holo réécrites, piège du swipe de flip en plein écran), `CLAUDE.md` racine (paragraphe « Décor de l'atrium » : les textures holo ne sont plus à #153 mais dans `scripts/gen-textures.mjs` ; paragraphe card-lab : contrôles Holo et Plein écran)

- [ ] **Step 1 :** adapter les specs e2e (aucune exécution locale).
- [ ] **Step 2 :** docs.
- [ ] **Step 3 : vérifications** — `npm run test:run`, `npm run lint`, `npx tsc --noEmit`, build avec variables factices → verts.
- [ ] **Step 4 : commit** `docs: holo dynamique des cartes (#153)` (et `test: …` séparé si des specs e2e changent).

## Rapport final attendu

Commits (hash + message), résultats tests/lint/tsc/build, poids des trois textures, jetons `card-holo-*` créés et arrêts de la maquette regroupés, écarts au plan, et points à vérifier sur capture : chaque rareté en grille (statique), démonstration dans l'inspecteur (et sa pause au retournement), plein écran au pointeur et au doigt, swipe de flip en plein écran, reveal de l'Atelier.
