// components/atelier/etabli/glyphs.tsx
// Glyphes de l'établi du graveur (issue #194, PR c), repris du prototype e3 (tour 8) :
// les motifs des poinçons (créature et registre, indexés par la valeur de l'API, '' = libre)
// et les icônes au trait du bon. Tous décoratifs (`aria-hidden`), en `currentColor`.

import type { ReactNode } from 'react';

const PUNCH_PATHS: Record<string, ReactNode> = {
  '': <path d="M12 4l8 8-8 8-8-8z" strokeDasharray="2.5 2.5" />,
  'animal-reel': (
    <>
      <ellipse cx="12" cy="15.5" rx="4" ry="3.4" />
      <circle cx="6" cy="10" r="1.7" />
      <circle cx="9.6" cy="6.6" r="1.7" />
      <circle cx="14.4" cy="6.6" r="1.7" />
      <circle cx="18" cy="10" r="1.7" />
    </>
  ),
  'animal-fantastique': (
    <>
      <path d="M3 17c5 0 8-3 9-10 1 5 4 8 9 9-4 .5-7 1.5-9 4-2-2.5-5-3-9-3z" />
      <path d="M12 7v13" />
    </>
  ),
  'objet-mecanique': (
    <>
      <circle cx="12" cy="12" r="3" />
      <circle cx="12" cy="12" r="6.5" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
    </>
  ),
  'mineral-elemental': (
    <>
      <path d="M12 3l6 6.5L12 21 6 9.5z" />
      <path d="M6 9.5h12M12 3l-2 6.5L12 21l2-11.5z" />
    </>
  ),
  mignon: <path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z" />,
  brut: <path d="M3 18l3.5-8 3.5 3 3-6.5 3.5 5 4.5 6.5z" />,
  noble: (
    <>
      <path d="M3.5 12h5M15.5 12h5" />
      <path d="M8.5 12a3.5 2.2 0 0 0 7 0" />
      <path d="M6 8h12" />
    </>
  ),
};

/** Motif d'un poinçon (famille ou registre ; '' = libre). Rien pour une valeur inconnue. */
export function PunchGlyph({ glyph, className }: { glyph: string; className?: string }) {
  const paths = PUNCH_PATHS[glyph];
  if (!paths) return null;
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths}
    </svg>
  );
}

const ICON_PATHS = {
  pencil: <path d="M4 20l5-1L19.5 8.5a2.1 2.1 0 0 0-3-3L6 16l-2 4z" />,
  quill: (
    <>
      <path d="M4 20l5-1L19.5 8.5a2.1 2.1 0 0 0-3-3L6 16l-2 4z" />
      <path d="M14.5 7.5l2 2" />
    </>
  ),
  chevron: <path d="M6 9l6 6 6-6" />,
  burin: (
    <>
      <path d="M3 21l7.5-7.5" />
      <path d="M10 9l5 5" />
      <path d="M13 6l5-3 3 3-3 5z" />
      <path d="M10 9l3-3 5 5-3 3z" />
    </>
  ),
} as const;

export type EtabliIconName = keyof typeof ICON_PATHS;

/** Icône au trait du bon de gravure (crayon, plume, chevron, burin). */
export function EtabliIcon({ name, className }: { name: EtabliIconName; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}
