/** Bouton primaire = classe `bg-primary` seule (un `quiet tone="primary"` ne porte que `hover:bg-primary/10`). */
export const isPrimary = (b: HTMLElement): boolean => /(?:^|\s)bg-primary(?:\s|$)/.test(b.className);
