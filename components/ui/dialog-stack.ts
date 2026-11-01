// components/ui/dialog-stack.ts
// Pile des dialogues modaux ouverts (issue #187). Le dialogue du dessus est le
// seul interactif : tout enfant direct de `document.body` qui n'est pas lui
// reçoit l'attribut `inert` (jsdom 29 n'implémente pas la propriété, d'où
// `setAttribute`). Exemptés : les zones `[data-dialog-exempt]` (toasts) et
// l'overlay de dev de Next (`<nextjs-portal>`).
//
// Pose différée, retrait synchrone (#154) : poser `inert` sur la vingtaine
// d'enfants de `body` invalide le style de toute la salle derrière le dialogue
// (≈ 130 ms de la première image mesurés à l'ouverture de l'inspecteur). La pose
// est donc planifiée après la peinture de l'image qui suit l'ouverture
// (`requestAnimationFrame` puis `setTimeout(0)`), une seule fois quel que soit le
// nombre d'ouvertures, et annulée si la pile se vide avant. Le dialogue du dessus
// est recalculé à l'exécution. Le retrait, lui, reste synchrone (un dialogue
// dessous redevient interactif dès que celui du dessus part), comme
// `data-modal-open`. Conséquence assumée : pendant une image, la page derrière le
// voile reste atteignable ; en fond d'onglet (rAF suspendu) la pose attend le
// retour au premier plan.

import { FOCUSABLE_SELECTOR } from './focus-trap';

const EXEMPT_ATTRIBUTE = 'data-dialog-exempt';

const stack: HTMLElement[] = [];
/** Éléments sur lesquels la pile a posé `inert` : seuls ceux-là sont retirés. */
const inertedByStack = new Set<Element>();

/** Pose planifiée : `frame` = rAF en attente, `timer` = setTimeout(0) qui le suit. */
let pendingFrame: number | null = null;
let pendingTimer: number | null = null;

let scrollLocks = 0;
let originalOverflow = '';

function isExempt(node: Element): boolean {
  return node.hasAttribute(EXEMPT_ATTRIBUTE) || node.tagName === 'NEXTJS-PORTAL';
}

function topDialog(): HTMLElement | null {
  return stack.length > 0 ? stack[stack.length - 1] : null;
}

function shouldBeInert(child: Element, top: HTMLElement | null): boolean {
  return top !== null && child !== top && !child.contains(top) && !isExempt(child);
}

/** Retrait synchrone : rend l'interactivité à ce que la pile avait inerté et qui ne doit plus l'être. */
function releaseInert(): void {
  const top = topDialog();
  for (const child of Array.from(document.body.children)) {
    if (inertedByStack.has(child) && !shouldBeInert(child, top)) {
      child.removeAttribute('inert');
      inertedByStack.delete(child);
    }
  }
  // Éléments posés par la pile puis retirés de body : rien à restaurer.
  for (const node of Array.from(inertedByStack)) {
    if (node.parentElement !== document.body) inertedByStack.delete(node);
  }
}

/** Pose, à l'exécution de la planification : le dessus est celui de maintenant, jamais celui de l'ouverture. */
function claimInert(): void {
  const top = topDialog();
  if (top === null) return;
  for (const child of Array.from(document.body.children)) {
    if (shouldBeInert(child, top) && !child.hasAttribute('inert')) {
      child.setAttribute('inert', '');
      inertedByStack.add(child);
    }
  }
}

function cancelPendingInert(): void {
  if (pendingFrame !== null) {
    window.cancelAnimationFrame(pendingFrame);
    pendingFrame = null;
  }
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }
}

/** Une seule pose en attente à la fois ; rien à planifier quand la pile est vide. */
function scheduleInert(): void {
  if (stack.length === 0) {
    cancelPendingInert();
    return;
  }
  if (pendingFrame !== null || pendingTimer !== null) return;
  pendingFrame = window.requestAnimationFrame(() => {
    pendingFrame = null;
    pendingTimer = window.setTimeout(() => {
      pendingTimer = null;
      claimInert();
    }, 0);
  });
}

function syncInert(): void {
  releaseInert();
  scheduleInert();
}

/** Verrou du scroll à compteur : plusieurs appelants (dialogues, visionneuse) peuvent coexister. */
export function lockScroll(): void {
  if (scrollLocks === 0) {
    originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLocks += 1;
}

export function unlockScroll(): void {
  if (scrollLocks === 0) return;
  scrollLocks -= 1;
  if (scrollLocks === 0) document.body.style.overflow = originalOverflow;
}

/**
 * `data-modal-open` sur <html> tant qu'au moins un dialogue est empilé (#195) : app/globals.css met
 * alors en pause l'air de la salle derrière (`html[data-modal-open] main [data-air]`). L'inspecteur
 * vit dans un portal hors de `main` : sa propre lumière continue.
 */
function syncModalOpen(): void {
  document.documentElement.toggleAttribute('data-modal-open', stack.length > 0);
}

export function pushDialog(el: HTMLElement): void {
  if (stack.includes(el)) return;
  stack.push(el);
  lockScroll();
  syncInert();
  syncModalOpen();
}

export function removeDialog(el: HTMLElement): void {
  const index = stack.indexOf(el);
  if (index === -1) return;
  stack.splice(index, 1);
  unlockScroll();
  syncInert();
  syncModalOpen();
}

export function isTopDialog(el: HTMLElement): boolean {
  return stack.length > 0 && stack[stack.length - 1] === el;
}

export function openDialogCount(): number {
  return stack.length;
}

/** Focusables des zones exemptées d'`inert` (toasts) : atteignables au clavier depuis un dialogue. */
export function exemptFocusables(): HTMLElement[] {
  const zones = document.querySelectorAll<HTMLElement>(`[${EXEMPT_ATTRIBUTE}]`);
  const result: HTMLElement[] = [];
  zones.forEach((zone) => {
    result.push(...Array.from(zone.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)));
  });
  return result;
}
