// components/profil/ProfilToc.tsx
// Sommaire du carnet (#196, PR 5) : rangée d'onglets collée en haut du carnet sur bureau, cachée
// sous 768 px (les feuillets se suivent). Le nom accessible d'un lien est le titre seul : le numéro
// romain est décoratif. Sans état ni directive : utilisable côté serveur.
import { PROFIL_SECTIONS, feuilletAnchor } from './profil-sections';
import styles from './Carnet.module.css';

export function ProfilToc() {
  return (
    <nav aria-label="Sommaire du carnet" className={styles.toc}>
      <p className="font-display shrink-0 text-[0.8125rem] tracking-[0.14em]">Sommaire</p>
      <ol role="list" className="m-0 flex flex-1 list-none gap-0.5 p-0">
        {PROFIL_SECTIONS.map(section => (
          <li key={section.key} className="flex-1">
            <a href={`#${feuilletAnchor(section.headingId)}`} className={styles.tocLink}>
              <b aria-hidden="true" className="font-display font-bold">
                {section.numeral}
              </b>
              {section.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
