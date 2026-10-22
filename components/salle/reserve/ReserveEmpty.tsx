// components/salle/reserve/ReserveEmpty.tsx
// État vide de la Réserve (#191 ; prototype `.empty-box`) : une chemise vide, texte de l'ancienne grille
// (« Ta réserve est vide. ») et lien vers l'Atelier (`buttonClasses`, un `Link` n'a pas d'état indisponible).

import Link from 'next/link';
import { Grain } from '@/components/salle/Grain';
import { buttonClasses } from '@/components/ui/Button';
import styles from './ReserveEmpty.module.css';

export function ReserveEmpty() {
  return (
    <div className={styles.empty}>
      <div className={styles.tab}>
        <Grain id="empty:tab" kind="paper" />
        <span className={styles.tabLabel}>Chemise vide</span>
      </div>
      <div className={styles.body}>
        <Grain id="empty:folder" kind="paper" />
        <h2 className={styles.title}>Ta réserve est vide.</h2>
        <p className={styles.text}>Les cartes que tu remises depuis l’Exposition viendront s’y ranger, par catégorie.</p>
        <Link href="/atelier" className={buttonClasses()}>
          Invoque une carte
        </Link>
      </div>
    </div>
  );
}
