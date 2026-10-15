// components/card/DodojoSendMenu.tsx
// Menu « ⋯ » d'une quête ou d'une sous-étape non cochée quand Dodojo est
// connecté (RG-25) : composition de QuestActionsMenu (coquille partagée) et
// de useDodojoSend (envoi, verrou, toasts). Les autres actions de quête
// (découpage IA, RG-24) passent par extraItems, placées avant l'entrée Dodojo.
'use client';

import { QuestActionsMenu, type QuestMenuItem } from './QuestActionsMenu';
import { useDodojoSend, type DodojoSendOptions } from './useDodojoSend';

interface DodojoSendMenuProps extends DodojoSendOptions {
  /** Titre de la quête ou libellé de la sous-étape (nom accessible du bouton). */
  label: string;
  /** Entrées placées avant celle de Dodojo (ex. « Découper avec l'IA »). */
  extraItems?: QuestMenuItem[];
  /** Autre action en cours sur la quête (ex. découpage) : bouton « ⋯ » inerte. */
  disabled?: boolean;
}

export function DodojoSendMenu({ label, extraItems = [], disabled = false, ...options }: DodojoSendMenuProps) {
  const { item, isPending, dialog } = useDodojoSend(options);
  return (
    <>
      <QuestActionsMenu label={label} items={[...extraItems, item]} disabled={disabled || isPending} />
      {dialog}
    </>
  );
}
