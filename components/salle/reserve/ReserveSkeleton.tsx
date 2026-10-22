// components/salle/reserve/ReserveSkeleton.tsx
// État de chargement de la Réserve (#191, loading.tsx) : le squelette est la salle elle-même, deux chemises
// vides aux pochettes en attente (traits qui pulsent en opacité seule, `motion-safe`). `role="status"`
// réservé aux lecteurs d'écran, `aria-busy` sur la zone des chemises. Sans hook ni directive : composant serveur.

import { Grain } from '@/components/salle/Grain';
import { RoomHead } from '@/components/salle/RoomHead';
import { RoomShell } from '@/components/salle/RoomShell';
import folder from './Folder.module.css';

const FOLDERS = ['a', 'b'];
const SLEEVES = [0, 1];

function SleevePlaceholder() {
  return (
    <div aria-hidden="true" className="flex w-[14.375rem] shrink-0 flex-col gap-2.5">
      <div className="aspect-[5/7] w-full bg-mat-rule-strong motion-safe:animate-pulse" />
      <div className="h-3.5 w-11/12 bg-mat-rule-strong motion-safe:animate-pulse" />
      <div className="h-1.5 w-full bg-mat-rule motion-safe:animate-pulse" />
      <div className="h-16 w-full bg-mat-rule motion-safe:animate-pulse" />
    </div>
  );
}

export function ReserveSkeleton() {
  return (
    <RoomShell salle="reserve">
      <RoomHead className="mb-10" title="Réserve" />
      <p role="status" className="sr-only">
        Chargement de la Réserve…
      </p>
      <div aria-busy="true" className="flex flex-col gap-[46px] pt-8 lg:flex-row lg:flex-wrap lg:items-start lg:gap-x-7 lg:gap-y-[58px]">
        {FOLDERS.map(id => (
          <div key={id} data-skeleton-folder className={folder.folder}>
            <div className={folder.tab} aria-hidden="true">
              <Grain id={`skeleton-tab-${id}`} kind="paper" />
              <span className="mt-1 h-3 w-20 bg-mat-rule-strong motion-safe:animate-pulse" />
            </div>
            <div className={folder.body}>
              <Grain id={`skeleton-${id}`} kind="paper" />
              <div className="flex gap-3.5 overflow-hidden py-1.5 lg:gap-5">
                {SLEEVES.map(n => (
                  <SleevePlaceholder key={n} />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </RoomShell>
  );
}
