// components/card/inspector/InspectorHeader.tsx
// En-tête lapidaire de la fiche de conservation (#195 ; prototype d/boucle-11 inspecteur.html
// `.f-head`) : sur-titre « Fiche de conservation », nom du VRAI stade en h1 (Cinzel, passe à la
// ligne : un nom long ne pousse jamais « ⋯ » ni « × » hors de l'écran), projet d'origine (omis
// s'il manque), puis le menu de carte (0c) et « Fermer l'inspecteur ». Fond opaque, aucune lumière.
'use client';

import type { ReactNode, RefObject } from 'react';
import { Button } from '@/components/ui/Button';

export interface InspectorHeaderProps {
  name: string;
  project: string | null;
  menu: ReactNode;
  closeRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}

export const SHEET_OVERLINE = 'Fiche de conservation';

export function InspectorHeader({ name, project, menu, closeRef, onClose }: InspectorHeaderProps) {
  return (
    <header className="flex items-start gap-0.5 border-b border-mat-rule-strong bg-void py-2 pl-4 pr-1.5 md:pb-4 md:pl-7 md:pr-4 md:pt-[18px]">
      <div className="min-w-0 flex-1 pt-0.5">
        <span className="block text-xs italic leading-snug text-muted md:text-sm">{SHEET_OVERLINE}</span>
        <h1 className="font-display text-2xl font-semibold leading-tight tracking-[0.08em] text-ink [overflow-wrap:anywhere] md:text-4xl">
          {name}
        </h1>
        {project && <p className="text-sm italic leading-snug text-muted [overflow-wrap:anywhere]">{project}</p>}
      </div>
      {menu}
      <Button
        ref={closeRef}
        variant="quiet"
        onClick={onClose}
        aria-label="Fermer l'inspecteur"
        className="min-w-11 flex-shrink-0 px-0!"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </Button>
    </header>
  );
}
