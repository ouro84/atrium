// components/card/DodojoSendMenu.tsx
// Menu « ⋯ » d'une quête ou d'une sous-étape non cochée (RG-25) : envoi vers
// Dodojo, renvoi confirmé, toasts de résultat. Premier occupant du menu « ⋯ »
// de l'inspecteur (le découpage IA, #162, y ajoutera son entrée).
'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { sendToDodojo, type SendResult } from '@/lib/dodojo-send-actions';
import { formatSentDate, type SendMode, type SendTarget } from '@/lib/dodojo/send';
import { DODOJO_MESSAGES } from '@/lib/dodojo/shared';
import { useToast } from '@/components/ui/ToastProvider';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface DodojoSendMenuProps {
  cardId: string;
  target: SendTarget;
  /** Titre de la quête ou libellé de la sous-étape (nom accessible du bouton). */
  label: string;
  status: 'connected' | 'reconnect';
  sent: boolean;
  sentAt: string | null;
  dodojoUrl: string;
  /** Injectés par les tests. */
  navigate?: (url: string) => void;
  openExternal?: (url: string) => void;
}

const PARTIAL_TOAST_MS = 8000;

// Verrou de module, indexé par quête : un envoi de quête crée aussi ses
// sous-étapes, donc un envoi de sous-étape (ou « Réessayer ») qui se chevauche
// créerait un doublon définitif (Dodojo ne supprime rien).
const sendingQuests = new Set<string>();

export function DodojoSendMenu({
  cardId,
  target,
  label,
  status,
  sent,
  sentAt,
  dodojoUrl,
  navigate = url => window.location.assign(url),
  openExternal = url => window.open(url, '_blank', 'noopener,noreferrer'),
}: DodojoSendMenuProps) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { showToast } = useToast();
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    itemRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    }
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  function run(mode: SendMode) {
    if (sendingQuests.has(target.questId)) {
      showToast(DODOJO_MESSAGES.sendInProgress);
      return;
    }
    sendingQuests.add(target.questId);
    startTransition(async () => {
      try {
        let result: SendResult;
        try {
          result = await sendToDodojo(cardId, target, mode);
        } catch (error) {
          console.error('[DodojoSendMenu] envoi', error instanceof Error ? error.message : error);
          showToast(DODOJO_MESSAGES.sendFailed);
          return;
        }
        if (result.ok) {
          showToast(DODOJO_MESSAGES.sent, {
            action: { label: DODOJO_MESSAGES.openDodojo, onClick: () => openExternal(dodojoUrl) },
          });
          return;
        }
        showToast(
          result.error,
          result.sent > 0
            ? { action: { label: DODOJO_MESSAGES.retry, onClick: () => run('send') }, durationMs: PARTIAL_TOAST_MS }
            : undefined
        );
      } finally {
        sendingQuests.delete(target.questId);
      }
    });
  }

  function choose() {
    setOpen(false);
    if (status === 'reconnect') {
      showToast(DODOJO_MESSAGES.expired, {
        action: { label: DODOJO_MESSAGES.openProfile, onClick: () => navigate('/profil') },
        durationMs: PARTIAL_TOAST_MS,
      });
      return;
    }
    if (sent) {
      // L'entrée de menu se démonte : le focus doit revenir au déclencheur,
      // que ConfirmDialog restaure à sa fermeture.
      triggerRef.current?.focus();
      setConfirming(true);
    } else {
      run('send');
    }
  }

  return (
    <div ref={containerRef} className="relative flex-shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Actions : ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={isPending}
        onClick={() => setOpen(value => !value)}
        className="flex h-11 w-11 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={`Actions : ${label}`}
          className="absolute right-0 top-full z-10 mt-1 w-56 rounded-md border border-surface-raised bg-surface p-1 shadow-lg"
        >
          <button
            ref={itemRef}
            type="button"
            role="menuitem"
            onClick={choose}
            className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm text-ink transition-colors hover:bg-surface-raised"
          >
            {sent && status === 'connected' ? DODOJO_MESSAGES.resend : DODOJO_MESSAGES.send}
          </button>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        title={DODOJO_MESSAGES.resendTitle}
        description={DODOJO_MESSAGES.resendBody(sentAt ? formatSentDate(sentAt) : '—')}
        confirmLabel={DODOJO_MESSAGES.resendConfirm}
        onConfirm={() => {
          setConfirming(false);
          run('resend');
        }}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
