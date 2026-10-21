// components/salle/entree/BilletParts.tsx
// Éléments communs aux corps de billet de l'Entrée (Cabinet des feuilles, PR 4, issue #197) :
// titre (cible du focus quand la vue change), alerte (UNE seule par écran) et flèche de retour
// décorative. Sans hook ni directive : utilisable côté serveur comme côté client.

import type { ReactNode, Ref } from 'react';

/**
 * Titre du billet. `tabIndex={-1}` : le focus y est déplacé quand la vue change (le bouton qui
 * l'avait disparaît), sans entrer dans l'ordre de tabulation ni dessiner d'anneau sur du texte.
 */
export function BilletTitle({ children, ref }: { children: ReactNode; ref?: Ref<HTMLHeadingElement> }) {
  return (
    <h1 ref={ref} tabIndex={-1} className="font-display text-xl font-semibold tracking-[0.06em] text-ink outline-none">
      {children}
    </h1>
  );
}

/** Texte d'aide sous le titre. */
export function BilletLede({ children }: { children: ReactNode }) {
  return <p className="-mt-1.5 text-sm leading-snug text-muted">{children}</p>;
}

/**
 * Erreur du billet : le SEUL `role="alert"` de l'écran (on ne passe pas `error` à `Field`, qui en
 * rendrait un second) ; les champs fautifs le désignent par `aria-describedby`.
 */
export function BilletAlert({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p role="alert" id={id} className="flex items-start gap-2 text-sm font-bold leading-snug text-danger">
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className="mt-0.5 shrink-0"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5v5.5M12 16.5v.01" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

/** Flèche de retour, décorative : le nom accessible du bouton reste « Retour à la connexion ». */
export function BackArrow() {
  return <span aria-hidden="true">←</span>;
}
