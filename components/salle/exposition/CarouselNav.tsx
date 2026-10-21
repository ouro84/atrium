// components/salle/exposition/CarouselNav.tsx
// Navigation du carrousel mobile de l'Exposition (#190), téléphone seulement : flèches Carte précédente /
// Carte suivante, repère « 2 / 5 », et une pastille par carte : un petit
// rond de la couleur du type, rempli à la proportion de quêtes cochées (conic-gradient statique),
// l'actuelle cerclée ; chaque pastille est un bouton de 44 px de zone cliquable. Le repère est un
// <p aria-live="polite"> sans rôle : la zone de toasts reste le seul role="status" de la salle. Le nom de
// la carte n'est PAS écrit dans le repère (même en sr-only) : beaucoup d'e2e font page.getByText(nom) en
// mode strict et un second texte les casserait ; il vit dans le nom accessible des pastilles.
'use client';

import type { CSSProperties } from 'react';
import { TYPE_COLOR_VAR } from '@/components/card/CardBase';
import { Button } from '@/components/ui/Button';
import { stepSlot } from '@/lib/exposition-carousel';
import type { Card } from '@/types';
import styles from './CarouselNav.module.css';

export interface CarouselNavProps {
  names: string[];
  types: Card['type'][];
  /** Proportion de quêtes cochées par carte, entre 0 et 1. */
  progress: number[];
  current: number;
  onGo: (index: number) => void;
}

function Arrow({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d={direction === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CarouselNav({ names, types, progress, current, onGo }: CarouselNavProps) {
  const count = names.length;
  if (count === 0) return null;
  const atStart = current <= 0;
  const atEnd = current >= count - 1;

  return (
    <div className={`${styles.nav} md:hidden`}>
      <div className={styles.where}>
        {/* aria-disabled + garde dans onClick, jamais disabled : le focus ne doit pas partir sur <body>. */}
        <Button
          variant="quiet"
          className="w-11! rounded-full! px-0!"
          aria-label="Carte précédente"
          aria-disabled={atStart || undefined}
          onClick={() => {
            if (!atStart) onGo(stepSlot(current, -1, count));
          }}
        >
          <Arrow direction="left" />
        </Button>
        <p aria-live="polite" className={styles.count}>
          {current + 1} / {count}
        </p>
        <Button
          variant="quiet"
          className="w-11! rounded-full! px-0!"
          aria-label="Carte suivante"
          aria-disabled={atEnd || undefined}
          onClick={() => {
            if (!atEnd) onGo(stepSlot(current, 1, count));
          }}
        >
          <Arrow direction="right" />
        </Button>
      </div>
      <div className={styles.dots}>
        {names.map((name, i) => (
          <button
            key={i}
            type="button"
            className={styles.dot}
            aria-label={`Carte ${i + 1} sur ${count} : ${name}`}
            aria-current={i === current ? 'true' : undefined}
            onClick={() => onGo(i)}
          >
            <span
              aria-hidden="true"
              className={styles.disc}
              style={
                {
                  '--t': TYPE_COLOR_VAR[types[i]],
                  '--p': String(Math.min(Math.max(progress[i] ?? 0, 0), 1)),
                } as CSSProperties
              }
            />
          </button>
        ))}
      </div>
    </div>
  );
}
