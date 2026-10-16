// components/profil/DodojoClient.tsx
// Section Dodojo de /profil (RG-25) : trois états, connecté / à reconnecter /
// absent. L'UI ne reçoit jamais de token ni de client_id, seulement l'état.
'use client';

import { useState, useTransition } from 'react';
import { connectDodojo, disconnectDodojo, syncDodojoNow } from '@/lib/dodojo-actions';
import { DODOJO_MESSAGES, type DodojoStatus } from '@/lib/dodojo/shared';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface DodojoClientProps {
  status: DodojoStatus;
  /** Retour de /api/dodojo/callback avec ?dodojo=error. */
  oauthError: boolean;
  dodojoUrl: string;
  /** Injecté par les tests ; navigation complète vers Dodojo par défaut. */
  navigate?: (url: string) => void;
}

const PRIMARY_BUTTON =
  'min-h-11 w-fit rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON =
  'min-h-11 w-fit rounded-md border border-surface-raised bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50';

export function DodojoClient({
  status,
  oauthError,
  dodojoUrl,
  navigate = url => window.location.assign(url),
}: DodojoClientProps) {
  const [error, setError] = useState<string | null>(oauthError ? DODOJO_MESSAGES.oauthFailed : null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  function connect() {
    setError(null);
    setSyncMessage(null);
    startTransition(async () => {
      const result = await connectDodojo();
      if (result.error || !result.url) {
        setError(result.error ?? DODOJO_MESSAGES.oauthFailed);
        return;
      }
      navigate(result.url);
    });
  }

  function syncNow() {
    setError(null);
    setSyncMessage(null);
    startTransition(async () => {
      try {
        const result = await syncDodojoNow();
        if (result.ok) setSyncMessage(result.message);
        else setError(result.message);
      } catch (syncError) {
        console.error('[DodojoClient] synchro', syncError instanceof Error ? syncError.message : syncError);
        setError(DODOJO_MESSAGES.syncFailed);
      }
    });
  }

  function disconnect() {
    setConfirming(false);
    setError(null);
    setSyncMessage(null);
    startTransition(async () => {
      const result = await disconnectDodojo();
      if (result.error) setError(result.error);
    });
  }

  const loginHint = (
    <p className="text-sm text-muted">
      {DODOJO_MESSAGES.loginHint}{' '}
      <a href={dodojoUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">
        Ouvrir Dodojo
      </a>
    </p>
  );

  return (
    <div className="flex flex-col gap-4">
      {status === 'connected' && (
        <>
          <p className="text-sm text-ink">Connecté à Dodojo.</p>
          <button type="button" onClick={syncNow} disabled={isPending} className={PRIMARY_BUTTON}>
            {DODOJO_MESSAGES.syncNow}
          </button>
          <button type="button" onClick={() => setConfirming(true)} disabled={isPending} className={SECONDARY_BUTTON}>
            Déconnecter
          </button>
        </>
      )}

      {status === 'reconnect' && (
        <>
          <p className="text-sm text-ink">{DODOJO_MESSAGES.reconnectNeeded}</p>
          <button type="button" onClick={connect} disabled={isPending} className={PRIMARY_BUTTON}>
            Reconnecter
          </button>
          {loginHint}
        </>
      )}

      {status === 'absent' && (
        <>
          <p className="text-sm text-muted">Envoie tes quêtes dans Dodojo et rapatrie leurs coches.</p>
          <button type="button" onClick={connect} disabled={isPending} className={PRIMARY_BUTTON}>
            Connecter Dodojo
          </button>
          {loginHint}
        </>
      )}

      {syncMessage && <p role="status" className="text-sm text-ink">{syncMessage}</p>}

      {error && (
        <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <ConfirmDialog
        open={confirming}
        title={DODOJO_MESSAGES.disconnectTitle}
        description={DODOJO_MESSAGES.disconnectBody}
        confirmLabel="Déconnecter"
        onConfirm={disconnect}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
