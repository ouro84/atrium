// components/salle/reserve/Folder.tsx
// Chemise de papier fort d'une catégorie de la Réserve (#191 ; prototype d/boucle-11 reserve.html `.folder`) :
// l'onglet dépasse en haut et porte la catégorie (`h2`) et l'effectif en CHIFFRE `aria-hidden` (jamais le texte
// « n cartes » : `getByText('3 cartes')` du sous-titre de salle doit rester unique) ; le corps porte la liste
// des pochettes, seul `role="list"` explicite de la salle (sélecteur e2e `main [role="list"] > li`).
// `headingId` vient de `useId()`, jamais du nom de catégorie (espaces, guillemets, « Sans catégorie »…).
'use client';

import { useId } from 'react';
import { Grain } from '@/components/salle/Grain';
import { Sleeve } from '@/components/salle/reserve/Sleeve';
import type { ReserveFolder } from '@/lib/reserve';
import styles from './Folder.module.css';

export function Folder({ folder, onOpen }: { folder: ReserveFolder; onOpen: (id: string) => void }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={styles.folder}>
      <div className={styles.tab}>
        <Grain id={`${folder.key}:tab`} kind="paper" />
        <h2 id={headingId} className={styles.heading}>
          {folder.label}
        </h2>
        <span aria-hidden="true" className={styles.count}>
          {folder.cards.length}
        </span>
      </div>
      <div className={styles.body}>
        <Grain id={`${folder.key}:folder`} kind="paper" />
        <ul role="list" className={styles.sleeves}>
          {folder.cards.map(card => (
            <Sleeve key={card.id} card={card} onOpen={onOpen} />
          ))}
        </ul>
      </div>
    </section>
  );
}
