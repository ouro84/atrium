// components/card/DodojoSendMenu.tsx
// Menu « ⋯ » réduit à l'entrée Dodojo (RG-25) d'une quête ou d'une sous-étape
// non cochée. Depuis #162 : simple composition de QuestActionsMenu (coquille
// partagée) et de useDodojoSend (logique d'envoi, verrou, toasts). La PR b de
// #162 y ajoutera l'entrée « Découper avec l'IA » (RG-24).
'use client';

import { QuestActionsMenu } from './QuestActionsMenu';
import { useDodojoSend, type DodojoSendOptions } from './useDodojoSend';

interface DodojoSendMenuProps extends DodojoSendOptions {
  /** Titre de la quête ou libellé de la sous-étape (nom accessible du bouton). */
  label: string;
}

export function DodojoSendMenu({ label, ...options }: DodojoSendMenuProps) {
  const { item, isPending, dialog } = useDodojoSend(options);
  return (
    <>
      <QuestActionsMenu label={label} items={[item]} disabled={isPending} />
      {dialog}
    </>
  );
}
