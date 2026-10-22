// components/profil/DodojoClient.tsx
// Section Dodojo de /profil (RG-25) : trois états, connecté / à reconnecter /
// absent. L'UI ne reçoit jamais de token ni de client_id, seulement l'état.
'use client';

import { useState, useTransition } from 'react';
import { connectDodojo, disconnectDodojo, syncDodojoNow } from '@/lib/dodojo-actions';
import { DODOJO_MESSAGES, type DodojoStatus } from '@/lib/dodojo/shared';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Button } from '@/components/ui/Button';
import { LinkIcon } from './profil-icons';

interface DodojoClientProps {
  status: DodojoStatus;
  /** Retour de /api/dodojo/callback avec ?dodojo=error. */
  oauthError: boolean;
  dodojoUrl: string;
  /** Injecté par les tests ; navigation complète vers Dodojo par défaut. */
  navigate?: (url: string) => void;
}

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
    <p className="bg-surface px-3 py-2.5 text-sm leading-snug text-muted ring-1 ring-mat-rule [overflow-wrap:anywhere]">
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
          <p className="flex items-center gap-2.5 text-ink">
            <LinkIcon className="shrink-0 text-primary" />
            <b className="font-bold">Connecté à Dodojo.</b>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={syncNow} disabled={isPending}>
              {DODOJO_MESSAGES.syncNow}
            </Button>
            <Button variant="quiet" tone="danger" onClick={() => setConfirming(true)} disabled={isPending}>
              Déconnecter
            </Button>
          </div>
        </>
      )}

      {status === 'reconnect' && (
        <>
          <p className="text-sm text-ink">{DODOJO_MESSAGES.reconnectNeeded}</p>
          <Button onClick={connect} disabled={isPending} className="w-fit">
            Reconnecter
          </Button>
          {loginHint}
        </>
      )}

      {status === 'absent' && (
        <>
          <Button onClick={connect} disabled={isPending} className="w-fit">
            <LinkIcon />
            Connecter Dodojo
          </Button>
          {loginHint}
        </>
      )}

      {syncMessage && (
        <p role="status" className="text-sm text-ink [overflow-wrap:anywhere]">
          {syncMessage}
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger [overflow-wrap:anywhere]">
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
