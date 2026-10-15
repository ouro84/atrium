// components/card/useDodojoSend.tsx
// Entrée « Envoyer / Renvoyer vers Dodojo » du menu d'actions de quête
// (RG-25) : envoi, renvoi confirmé, toasts, verrou par quête. Extrait de
// DodojoSendMenu (issue #162) pour cohabiter avec le découpage IA (RG-24)
// dans un même menu « ⋯ » (QuestActionsMenu).
'use client';

import { useState, useTransition, type ReactNode } from 'react';
import { sendToDodojo, type SendResult } from '@/lib/dodojo-send-actions';
import { formatSentDate, type SendMode, type SendTarget } from '@/lib/dodojo/send';
import { DODOJO_MESSAGES } from '@/lib/dodojo/shared';
import { useToast } from '@/components/ui/ToastProvider';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { QuestMenuItem } from './QuestActionsMenu';

const PARTIAL_TOAST_MS = 8000;

// Verrou de module, indexé par quête : un envoi de quête crée aussi ses
// sous-étapes, donc un envoi de sous-étape (ou « Réessayer ») qui se chevauche
// créerait un doublon définitif (Dodojo ne supprime rien).
const sendingQuests = new Set<string>();

/** Un envoi Dodojo est-il en cours pour cette quête ou l'une de ses sous-étapes ? */
export function isQuestSendingToDodojo(questId: string): boolean {
  return sendingQuests.has(questId);
}

export interface DodojoSendOptions {
  cardId: string;
  target: SendTarget;
  status: 'connected' | 'reconnect';
  sent: boolean;
  sentAt: string | null;
  dodojoUrl: string;
  /** Injectés par les tests. */
  navigate?: (url: string) => void;
  openExternal?: (url: string) => void;
}

export function useDodojoSend({
  cardId,
  target,
  status,
  sent,
  sentAt,
  dodojoUrl,
  navigate = url => window.location.assign(url),
  openExternal = url => window.open(url, '_blank', 'noopener,noreferrer'),
}: DodojoSendOptions): { item: QuestMenuItem; isPending: boolean; dialog: ReactNode } {
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { showToast } = useToast();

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
          console.error('[useDodojoSend] envoi', error instanceof Error ? error.message : error);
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

  // Le focus est déjà revenu au bouton « ⋯ » (QuestActionsMenu) :
  // ConfirmDialog le restaure à sa fermeture.
  function choose() {
    if (status === 'reconnect') {
      showToast(DODOJO_MESSAGES.expired, {
        action: { label: DODOJO_MESSAGES.openProfile, onClick: () => navigate('/profil') },
        durationMs: PARTIAL_TOAST_MS,
      });
      return;
    }
    if (sent) setConfirming(true);
    else run('send');
  }

  return {
    item: {
      id: 'dodojo',
      label: sent && status === 'connected' ? DODOJO_MESSAGES.resend : DODOJO_MESSAGES.send,
      onSelect: choose,
    },
    isPending,
    dialog: (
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
    ),
  };
}
