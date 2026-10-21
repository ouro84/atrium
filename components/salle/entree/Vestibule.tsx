// components/salle/entree/Vestibule.tsx
// Vestibule de l'Entrée (Cabinet des feuilles, PR 4, issue #197 ; prototype d/boucle-11
// entree.html) : une feuille accrochée dans sa lumière, le mot ATRIUM, la devise et, sur bureau,
// les horaires du cabinet. Le logo n'y figure qu'UNE fois (décoratif : le mot ATRIUM est lu à côté).
// Textes à l'encre du thème (`text-ink`) : le badigeon de jour est trop moyen pour un gris atténué.
// Fermé (/offline) : devise et horaires disent que le cabinet est fermé, la feuille est éteinte.
// Sans hook ni directive : utilisable dans un composant serveur.

import { Logo } from '@/components/ui/Logo';
import { HungSheet } from './HungSheet';

const MOTTO_OPEN = 'Le cabinet de tes projets, ouvert à toi seul.';
const MOTTO_CLOSED = 'Le cabinet est fermé pour l’instant.';

export function Vestibule({ closed }: { closed: boolean }) {
  const rows: Array<[term: string, detail: string]> = [
    ['Exposition', 'cinq projets à l’honneur'],
    ['Réserve', 'les cartes au repos'],
    ['Panthéon', 'les projets achevés'],
    ['Horaires', closed ? 'réouverture avec le réseau' : 'de jour comme de nuit'],
  ];
  return (
    <div className="relative z-[1] flex flex-1 flex-col items-center justify-center gap-3 px-6 pt-[52px] pb-[18px] text-center md:flex-[1.25] md:flex-row md:gap-14 md:px-12 md:py-20 md:text-left">
      <HungSheet closed={closed} />
      <div className="relative z-[1] flex flex-col items-center md:items-start">
        <Logo size={32} className="mb-3 text-primary" />
        <p className="font-display m-0 ml-[0.3em] text-3xl font-bold leading-none tracking-[0.3em] text-ink md:ml-0 md:text-6xl">
          ATRIUM
        </p>
        <p className="mt-2 text-lg italic text-ink md:max-w-[18ch] md:text-xl">{closed ? MOTTO_CLOSED : MOTTO_OPEN}</p>
        <dl className="mt-[30px] hidden max-w-[340px] grid-cols-[auto_1fr] gap-x-[18px] gap-y-1.5 border-t border-mat-rule-strong pt-4 text-sm md:grid">
          {rows.map(([term, detail]) => (
            <div key={term} className="contents">
              <dt className="font-display pt-px text-[0.8125rem] font-semibold tracking-[0.08em] text-ink">{term}</dt>
              <dd className="m-0 italic text-ink">{detail}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
