// components/profil/ProfilLayout.tsx
// Mise en page de /profil (#196, Cabinet des feuilles, PR 5) : le carnet du membre. Cadre de salle
// (RoomShell + RoomHead, zone d'air PROFIL_AIR), couverture entoilée, sommaire collant sur bureau,
// puis six feuillets de papier dans l'ordre de `PROFIL_SECTIONS`. Présentatif : la page serveur lui
// passe les cinq premiers feuillets déjà construits ; le sixième (Session) vit ici.
import type { ReactNode } from 'react';
import { RoomShell } from '@/components/salle/RoomShell';
import { RoomHead } from '@/components/salle/RoomHead';
import { Grain } from '@/components/salle/Grain';
import { ProfilSection } from './ProfilSection';
import { SessionSection } from './SessionSection';
import { ProfilToc } from './ProfilToc';
import { PROFIL_SECTIONS, type ProfilSectionKey } from './profil-sections';
import { PROFIL_AIR } from './profil-air';
import styles from './Carnet.module.css';

interface ProfilLayoutProps {
  identite: ReactNode;
  stats: ReactNode;
  apparence: ReactNode;
  categories: ReactNode;
  dodojo: ReactNode;
}

type ContentKey = Exclude<ProfilSectionKey, 'session'>;

export function ProfilLayout({ identite, stats, apparence, categories, dodojo }: ProfilLayoutProps) {
  const contents: Record<ContentKey, ReactNode> = { identite, stats, apparence, categories, dodojo };
  return (
    <RoomShell salle="profil" air={PROFIL_AIR}>
      <div className="mx-auto max-w-[1080px]">
        <RoomHead title="Profil" meta="Le carnet du membre" className="mb-6 md:px-[22px]" />
        <div className={`${styles.book} -mx-2 md:mx-0`}>
          <Grain id="carnet" kind="cloth" />
          <ProfilToc />
          <div className={styles.sheets}>
            {PROFIL_SECTIONS.filter(s => s.key !== 'session').map(s => (
              <ProfilSection key={s.key} id={s.headingId} title={s.title} numeral={s.numeral} intro={s.intro}>
                {contents[s.key as ContentKey]}
              </ProfilSection>
            ))}
            <SessionSection />
          </div>
        </div>
      </div>
    </RoomShell>
  );
}
