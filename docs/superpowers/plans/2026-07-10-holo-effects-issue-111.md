# Effets holo/holo suprême renforcés (issue #111) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Renforcer visuellement les habillages holo (UR) et holo suprême (LR) avec un gradient conique tournant + particules scintillantes CSS pur, réservé au contexte `CardInspector` (perf grille préservée).

**Architecture:** `CardBase` reçoit une nouvelle prop `richEffects?: boolean` (défaut `false`). Quand `true` et `shineTier !== 'none'`, deux classes CSS supplémentaires (`.richHolo`/`.richHoloSupreme`) s'ajoutent, portant le gradient conique + particules, avec teinte or (UR) vs prismatique (LR) et intensité différenciée. `CardInspector` est le seul appelant à passer `richEffects={true}`.

**Tech Stack:** CSS Modules (pas de nouvelle dépendance), TypeScript strict, Vitest + Testing Library.

## Global Constraints

- Aucune nouvelle dépendance (pas de canvas/WebGL/lib d'animation) — CSS pur uniquement (`conic-gradient`, multi `box-shadow` animés, `@keyframes`).
- Le tilt pointeur reste exclusif à `holo-supreme`, jamais étendu à `holo` (UR).
- Rendu enrichi actif **uniquement** en contexte `CardInspector` — les grilles (Exposition/Réserve/Panthéon) gardent le rendu allégé actuel (`.cardHolo`/`.cardHoloSupreme` inchangés).
- `prefers-reduced-motion: reduce` neutralise gradient tournant + particules (état statique), aura conservée — même principe que l'existant.
- Aucun changement à `getShineTier`/`lib/card-evolution.ts`.

---

### Task 1: Prop `richEffects` sur `CardBase`, classes conditionnelles

**Files:**
- Modify: `components/card/CardBase.tsx`
- Modify: `components/card/CardBase.test.tsx`

**Interfaces:**
- Produces: `CardBaseProps` gagne `richEffects?: boolean` (défaut `false`). Classe `styles.richHolo` posée quand `richEffects && shineTier === 'holo'`, `styles.richHoloSupreme` quand `richEffects && shineTier === 'holo-supreme'`, en plus des classes `.cardHolo`/`.cardHoloSupreme` existantes (non retirées).

- [ ] **Step 1: Write the failing test**

Ajouter dans `components/card/CardBase.test.tsx`, dans le describe existant `'CardBase — habillage holo/holo-suprême par rareté (indépendant du stade)'` :

```typescript
it("n'ajoute pas le rendu enrichi par défaut (richEffects absent)", () => {
  renderCardBase({ rarity: 'UR' }); // helper existant du fichier, adapter selon signature réelle
  const article = screen.getByRole('article', { hidden: true });
  expect(article.className).not.toMatch(/richHolo/);
});

it('ajoute le rendu enrichi UR quand richEffects=true', () => {
  renderCardBase({ rarity: 'UR', richEffects: true });
  const article = screen.getByRole('article', { hidden: true });
  expect(article.className).toMatch(/richHolo\b/);
  expect(article.className).not.toMatch(/richHoloSupreme/);
});

it('ajoute le rendu enrichi LR (holo-supreme) quand richEffects=true, distinct de UR', () => {
  renderCardBase({ rarity: 'LR', richEffects: true });
  const article = screen.getByRole('article', { hidden: true });
  expect(article.className).toMatch(/richHoloSupreme/);
});

it("n'ajoute aucun rendu enrichi pour une rareté sans shine (SR/SSR) même avec richEffects=true", () => {
  renderCardBase({ rarity: 'SR', richEffects: true });
  const article = screen.getByRole('article', { hidden: true });
  expect(article.className).not.toMatch(/richHolo/);
});
```

Si le fichier n'a pas de helper `renderCardBase`, inspecter les tests existants du même describe (`'UR dès le stade Base → habillage holo'` etc.) pour reprendre exactement le pattern de rendu déjà utilisé (probablement un objet `Card` construit inline + `render(<CardBase card={...} questsCompleted={0} questsTotal={0} stage="base" richEffects={...} />)`), et adapter les 4 tests ci-dessus à ce pattern plutôt qu'à un helper supposé.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/card/CardBase.test.tsx`
Expected: FAIL — `richHolo`/`richHoloSupreme` jamais présents (prop inexistante).

- [ ] **Step 3: Write minimal implementation**

Dans `components/card/CardBase.tsx`, modifier l'interface et la construction de `classNames` :

```typescript
export interface CardBaseProps {
  card: Card;
  questsCompleted: number;
  questsTotal: number;
  stage: CardStage;
  onClick?: () => void;
  className?: string;
  /** Rendu enrichi (gradient conique + particules) — réservé au contexte CardInspector, jamais en grille (perf). */
  richEffects?: boolean;
}
```

```typescript
export function CardBase({
  card,
  questsCompleted,
  questsTotal,
  stage,
  onClick,
  className,
  richEffects = false,
}: CardBaseProps) {
  // ... (inchangé jusqu'à classNames)

  const classNames = [
    styles.card,
    isHand         && styles.cardHand,
    isDeck         && styles.cardDeck,
    isArchived     && styles.cardArchived,
    isHolo         && styles.cardHolo,
    isHoloSupreme  && styles.cardHoloSupreme,
    richEffects && isHolo        && styles.richHolo,
    richEffects && isHoloSupreme && styles.richHoloSupreme,
    className,
  ].filter(Boolean).join(' ');

  // ... (reste inchangé)
```

Ajouter dans `components/card/CardBase.module.css` des classes placeholder minimales (le rendu complet arrive Task 2) pour que le test de présence de classe passe sans encore livrer l'effet visuel :

```css
/* ── Rendu enrichi (CardInspector uniquement) — Task 2 complète le rendu ── */
.richHolo {
}

.richHoloSupreme {
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/card/CardBase.test.tsx`
Expected: PASS (tous les tests existants + 4 nouveaux)

- [ ] **Step 5: Commit**

```bash
git add components/card/CardBase.tsx components/card/CardBase.module.css components/card/CardBase.test.tsx
git commit -m "feat: prop richEffects sur CardBase pour le rendu holo enrichi (issue #111)"
```

---

### Task 2: Rendu CSS enrichi — gradient conique + particules

**Files:**
- Modify: `components/card/CardBase.module.css`

**Interfaces:**
- Aucune nouvelle interface JS — uniquement du CSS sur les classes `.richHolo`/`.richHoloSupreme` déjà posées par la Task 1.

- [ ] **Step 1: Write the failing test**

```typescript
// components/card/CardBase.test.tsx (ajout dans le describe holo)
it('le rendu enrichi UR pose un gradient conique doré (teinte or)', () => {
  renderCardBase({ rarity: 'UR', richEffects: true }); // adapter au pattern réel du fichier
  const article = screen.getByRole('article', { hidden: true });
  const styleEl = document.querySelector('style') ?? getComputedStyle(article);
  // CSS Modules : on vérifie la présence de la classe, le rendu visuel réel
  // (conic-gradient) n'est pas testable en jsdom — ce test documente
  // l'intention, la validation réelle est visuelle (voir Task 4).
  expect(article.className).toMatch(/richHolo\b/);
});
```

Note : jsdom ne calcule pas les propriétés `conic-gradient`/`animation` réelles — ce test reste un test de présence de classe (déjà couvert Task 1). Cette étape n'ajoute donc **pas** de nouveau test automatisé au-delà de ceux de la Task 1 ; elle documente que la validation du rendu CSS lui-même est visuelle/manuelle (Task 4), conformément au critère de fait de l'issue ("validation visuelle/subjective").

- [ ] **Step 2: Passer directement à l'implémentation** (pas de nouveau test à faire échouer ici)

- [ ] **Step 3: Write the CSS**

Remplacer les classes placeholder dans `components/card/CardBase.module.css` :

```css
/* ── Rendu enrichi (CardInspector uniquement) ────────────────────────────── */

.richHolo {
  position: relative;
}

.richHolo::before {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: inherit;
  padding: 2px;
  background: conic-gradient(
    from var(--rich-angle, 0deg),
    color-mix(in oklch, oklch(0.55 0.180 55) 15%, transparent),
    oklch(0.55 0.180 55),
    color-mix(in oklch, oklch(0.55 0.180 55) 15%, transparent),
    color-mix(in oklch, oklch(0.55 0.180 55) 60%, transparent),
    color-mix(in oklch, oklch(0.55 0.180 55) 15%, transparent)
  );
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  animation: richRotate 6s linear infinite;
  pointer-events: none;
}

.richHolo::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    radial-gradient(circle, oklch(0.98 0.02 90) 1px, transparent 1.5px),
    radial-gradient(circle, oklch(0.98 0.02 90) 1px, transparent 1.5px),
    radial-gradient(circle, oklch(0.98 0.02 90) 1px, transparent 1.5px);
  background-size: 40% 40%, 55% 55%, 30% 30%;
  background-position: 15% 20%, 70% 60%, 40% 85%;
  background-repeat: no-repeat;
  animation: richSparkle 2.4s ease-in-out infinite;
}

.richHoloSupreme {
  position: relative;
}

.richHoloSupreme::before {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: inherit;
  padding: 2px;
  background: conic-gradient(
    from var(--rich-angle, 0deg),
    color-mix(in oklch, oklch(0.45 0.210 278) 15%, transparent),
    oklch(0.55 0.180 55),
    oklch(0.45 0.210 278),
    color-mix(in oklch, oklch(0.65 0.200 200) 70%, transparent),
    color-mix(in oklch, oklch(0.45 0.210 278) 15%, transparent)
  );
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  animation: richRotate 3.5s linear infinite;
  pointer-events: none;
}

.richHoloSupreme::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    radial-gradient(circle, oklch(0.98 0.02 90) 1px, transparent 1.5px),
    radial-gradient(circle, oklch(0.90 0.05 280) 1px, transparent 1.5px),
    radial-gradient(circle, oklch(0.98 0.02 90) 1px, transparent 1.5px),
    radial-gradient(circle, oklch(0.90 0.05 280) 1px, transparent 1.5px),
    radial-gradient(circle, oklch(0.98 0.02 90) 1px, transparent 1.5px);
  background-size: 30% 30%, 45% 45%, 25% 25%, 50% 50%, 35% 35%;
  background-position: 10% 15%, 75% 25%, 45% 55%, 20% 80%, 85% 70%;
  background-repeat: no-repeat;
  animation: richSparkle 1.6s ease-in-out infinite;
}

@keyframes richRotate {
  to { --rich-angle: 360deg; }
}

@keyframes richSparkle {
  0%, 100% { opacity: 0.35; }
  50%      { opacity: 1; }
}

@property --rich-angle {
  syntax: '<angle>';
  initial-value: 0deg;
  inherits: false;
}

@media (prefers-reduced-motion: reduce) {
  .richHolo::before,
  .richHoloSupreme::before {
    animation: none;
  }
  .richHolo::after,
  .richHoloSupreme::after {
    animation: none;
    opacity: 0.6;
  }
}
```

- [ ] **Step 4: Vérifier visuellement (pas de test automatisé pour le rendu CSS)**

Run: `npm run dev`, ouvrir `/exposition` ou `/atelier`, forcer une carte UR et une carte LR (Options avancées → Rareté), ouvrir `CardInspector` (nécessite Task 3 pour voir l'effet en contexte réel — sinon vérifier temporairement en ajoutant `richEffects` en dur sur un `CardBase` de test).

- [ ] **Step 5: Run non-régression**

Run: `npx vitest run components/card/CardBase.test.tsx`
Expected: PASS (aucun test cassé — le CSS n'affecte pas les assertions de classe)

- [ ] **Step 6: Commit**

```bash
git add components/card/CardBase.module.css
git commit -m "feat: gradient conique + particules pour le rendu holo enrichi (issue #111)"
```

---

### Task 3: `CardInspector` active le rendu enrichi

**Files:**
- Modify: `components/card/CardInspector.tsx`
- Modify: `components/card/CardInspector.test.tsx`

**Interfaces:**
- Consumes: `CardBase` avec la nouvelle prop `richEffects` (Task 1)

- [ ] **Step 1: Write the failing test**

Ajouter dans `components/card/CardInspector.test.tsx` :

```typescript
it('active richEffects sur la CardBase recto (rendu enrichi réservé à l\'inspector)', () => {
  const card = makeCard({ rarity: 'UR' }); // adapter au helper de fabrication de carte déjà présent dans ce fichier
  render(<CardInspector card={card} quests={[]} materials={[]} onClose={vi.fn()} />);
  const article = screen.getAllByRole('article', { hidden: true })[0];
  expect(article.className).toMatch(/richHolo\b/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: FAIL — `CardInspector` ne passe pas encore `richEffects`.

- [ ] **Step 3: Write minimal implementation**

Dans `components/card/CardInspector.tsx`, ligne ~218-223 :

```typescript
<CardBase
  card={card}
  questsCompleted={questsCompleted}
  questsTotal={questsTotal}
  stage={viewStage}
  richEffects
/>
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: PASS

- [ ] **Step 5: Run non-régression grille (Exposition/Réserve/Panthéon)**

Run: `npx vitest run components/card/ExpositionClient.test.tsx components/card/PantheonClient.test.tsx`
Expected: PASS — ces composants n'appellent pas `richEffects`, donc défaut `false`, aucun changement de classe attendu.

- [ ] **Step 6: Commit**

```bash
git add components/card/CardInspector.tsx components/card/CardInspector.test.tsx
git commit -m "feat: CardInspector active le rendu holo enrichi (issue #111)"
```

---

### Task 4: Vérification finale et Pull Request

- [ ] **Step 1: Lancer la suite complète**

Run: `npm run test:run && npm run lint && npm run build`
Expected: tout PASS.

- [ ] **Step 2: Vérifier manuellement dans le navigateur**

`npm run dev` → créer/afficher une carte UR et une carte LR → grille Exposition/Réserve/Panthéon : vérifier qu'aucun gradient/particule n'apparaît (rendu allégé inchangé) → ouvrir `CardInspector` sur chacune : vérifier gradient conique + particules, teinte or (UR) vs prismatique (LR), densité/vitesse plus marquée sur LR, tilt toujours actif uniquement sur LR. Activer `prefers-reduced-motion` (DevTools → Rendering → Emulate CSS media) et vérifier que gradient/particules se figent, aura reste visible.

- [ ] **Step 3: Push et ouverture de la PR**

```bash
git push -u origin feat/111-holo-effects-avances
gh pr create --title "feat: effets holo (UR)/holo suprême (LR) renforcés (#111)" --body "$(cat <<'EOF'
## Summary
- `CardBase` gagne une prop `richEffects` : gradient conique tournant + particules scintillantes, teinte or (UR) vs prismatique (LR), réservé au contexte `CardInspector` (perf grille préservée).
- Grilles (Exposition/Réserve/Panthéon) inchangées — aucune régression visuelle ni perf.

Closes #111

## Test plan
- [ ] `npm run test:run` vert
- [ ] `npm run lint` vert
- [ ] Vérif manuelle : grille sans effet enrichi, CardInspector avec effet enrichi UR/LR distincts
- [ ] `prefers-reduced-motion` neutralise gradient/particules, aura reste
EOF
)"
```

- [ ] **Step 4: Ne pas merger avant CI verte** (règle projet, CLAUDE.md).

---

## Branche

```bash
git checkout main
git pull
git checkout -b feat/111-holo-effects-avances
```
