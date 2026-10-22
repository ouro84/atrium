// components/ui/dialog-stack.ts
// Pile des dialogues modaux ouverts (issue #187). Le dialogue du dessus est le
// seul interactif : tout enfant direct de `document.body` qui n'est pas lui
// reçoit l'attribut `inert` (jsdom 29 n'implémente pas la propriété, d'où
// `setAttribute`). Exemptés : les zones `[data-dialog-exempt]` (toasts) et
// l'overlay de dev de Next (`<nextjs-portal>`).

import { FOCUSABLE_SELECTOR } from './focus-trap';

const EXEMPT_ATTRIBUTE = 'data-dialog-exempt';

const stack: HTMLElement[] = [];
/** Éléments sur lesquels la pile a posé `inert` : seuls ceux-là sont retirés. */
const inertedByStack = new Set<Element>();

let scrollLocks = 0;
let originalOverflow = '';

function isExempt(node: Element): boolean {
  return node.hasAttribute(EXEMPT_ATTRIBUTE) || node.tagName === 'NEXTJS-PORTAL';
}

function applyInert(): void {
  const top = stack.length > 0 ? stack[stack.length - 1] : null;
  for (const child of Array.from(document.body.children)) {
    const shouldBeInert = top !== null && child !== top && !child.contains(top) && !isExempt(child);
    if (shouldBeInert) {
      if (!child.hasAttribute('inert')) {
        child.setAttribute('inert', '');
        inertedByStack.add(child);
      }
    } else if (inertedByStack.has(child)) {
      child.removeAttribute('inert');
      inertedByStack.delete(child);
    }
  }
  // Éléments posés par la pile puis retirés de body : rien à restaurer.
  for (const node of Array.from(inertedByStack)) {
    if (node.parentElement !== document.body) inertedByStack.delete(node);
  }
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
  applyInert();
  syncModalOpen();
}

export function removeDialog(el: HTMLElement): void {
  const index = stack.indexOf(el);
  if (index === -1) return;
  stack.splice(index, 1);
  unlockScroll();
  applyInert();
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
