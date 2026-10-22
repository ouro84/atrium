// components/profil/ProfilSection.tsx
// Feuillet de papier du carnet de /profil (#196, PR 5) : papier tiré par hash de l'id
// (`--color-mat-sheet-N`), grain de papier, numéro romain en folio (téléphone) ou à gauche du titre
// (bureau), double filet sous le titre, intro en italique. `id` reste l'id du `h2` (nom de région lu
// par les e2e) ; la section porte l'ancre `feuillet-…` du sommaire. Le numéro et l'intro sont hors
// du `h2` : le nom accessible reste exactement le titre.
import type { CSSProperties, ReactNode } from 'react';
import { Grain } from '@/components/salle/Grain';
import { feuilletAnchor, sheetVariant } from './profil-sections';
import styles from './Carnet.module.css';

interface ProfilSectionProps {
  id: string;
  title: string;
  numeral?: string;
  intro?: string;
  children: ReactNode;
}

export function ProfilSection({ id, title, numeral, intro, children }: ProfilSectionProps) {
  const style = { '--sheet': `var(--color-mat-sheet-${sheetVariant(id)})` } as CSSProperties;
  return (
    <section
      id={feuilletAnchor(id)}
      aria-labelledby={id}
      style={style}
      className={`${styles.sheet} px-4 py-5 md:px-8 md:py-7`}
    >
      <Grain id={`feuillet-${id}`} kind="paper" />
      <div className="md:grid md:grid-cols-[auto_minmax(0,1fr)] md:items-baseline md:gap-x-3.5">
        {numeral && (
          <span
            aria-hidden="true"
            className="font-display absolute top-3.5 right-3 text-sm font-bold tracking-[0.08em] text-ink md:static md:col-start-1 md:row-start-1 md:min-w-8 md:text-lg"
          >
            {numeral}
          </span>
        )}
        <h2
          id={id}
          className="font-display border-b-[3px] border-double border-mat-rule-strong pb-2 text-lg font-semibold tracking-[0.08em] text-ink md:col-start-2 md:row-start-1"
        >
          {title}
        </h2>
        {intro && (
          <p className="mt-1 text-sm leading-snug text-muted italic md:col-start-2 md:row-start-2 md:max-w-[62ch]">
            {intro}
          </p>
        )}
      </div>
      <div className="mt-3.5 md:mt-5 md:ml-[calc(2rem+0.875rem)]">{children}</div>
    </section>
  );
}
