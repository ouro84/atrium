'use client';

// components/profil/ProfilError.tsx
// État d'erreur de /profil (#196, PR 5) : échec de chargement (session absente, erreur Supabase).
// Le carnet reste fermé : un avis sur papier dit quoi faire et propose un seul « Réessayer ». Aucune
// zone d'air : aucune lumière ne passe sur le message. Branché sur app/profil/error.tsx.
import { useEffect } from 'react';
import { RoomShell } from '@/components/salle/RoomShell';
import { RoomHead } from '@/components/salle/RoomHead';
import { Grain } from '@/components/salle/Grain';
import { Button } from '@/components/ui/Button';
import styles from './Carnet.module.css';

interface ProfilErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export function ProfilError({ error, reset }: ProfilErrorProps) {
  useEffect(() => {
    console.error('[ProfilError]', error);
  }, [error]);

  return (
    <RoomShell salle="profil">
      <div className="mx-auto max-w-[1080px]">
        <RoomHead title="Profil" meta="Le carnet du membre" className="mb-6 md:px-[22px]" />
        <div className={`${styles.book} -mx-2 md:mx-0`}>
          <Grain id="carnet" kind="cloth" />
          <div className={styles.sheets}>
            <div
              role="alert"
              className={`${styles.sheet} flex flex-col items-start gap-3 px-4 py-5 md:px-8 md:py-7`}
            >
              <Grain id="err-profil" kind="paper" />
              <h2 className="font-display text-lg font-semibold tracking-[0.08em] text-danger">
                Le carnet n’a pas pu s’ouvrir
              </h2>
              <p className="text-ink">Ton profil ne s’est pas chargé. Vérifie ta connexion, puis réessaie.</p>
              <Button onClick={reset}>Réessayer</Button>
            </div>
          </div>
        </div>
      </div>
    </RoomShell>
  );
}
