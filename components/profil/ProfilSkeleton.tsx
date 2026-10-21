// components/profil/ProfilSkeleton.tsx
// État de chargement de /profil (#196, PR 5) : le cadre du carnet (titre, couverture entoilée,
// feuillets de papier) avec des blocs qui respirent, sans zone d'air ni bouton. Branché sur
// app/profil/loading.tsx. Sans état ni directive.
import { RoomShell } from '@/components/salle/RoomShell';
import { RoomHead } from '@/components/salle/RoomHead';
import { Grain } from '@/components/salle/Grain';
import styles from './Carnet.module.css';

const SHEETS = [
  { id: 'skel-1', body: 110 },
  { id: 'skel-2', body: 150 },
  { id: 'skel-3', body: 44 },
  { id: 'skel-4', body: 180 },
] as const;

export function ProfilSkeleton() {
  return (
    <RoomShell salle="profil">
      <div className="mx-auto max-w-[1080px]">
        <RoomHead title="Profil" meta="Le carnet du membre" className="mb-6 md:px-[22px]" />
        <div className={`${styles.book} -mx-2 md:mx-0`} aria-busy="true">
          <Grain id="carnet" kind="cloth" />
          <div className={styles.sheets}>
            <p role="status" className="sr-only">
              Chargement du profil…
            </p>
            {SHEETS.map(sheet => (
              <div key={sheet.id} className={`${styles.sheet} px-4 py-5 md:px-8 md:py-7`} aria-hidden="true">
                <Grain id={sheet.id} kind="paper" />
                <span className={`${styles.skel} h-4 w-1/2`} />
                <span className={`${styles.skel} mt-2.5 h-2.5 w-4/5`} />
                <span className={`${styles.skel} mt-3.5`} style={{ height: sheet.body }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </RoomShell>
  );
}
