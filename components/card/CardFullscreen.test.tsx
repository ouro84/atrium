// @vitest-environment jsdom
// components/card/CardFullscreen.test.tsx
// Plein écran (tilt réel) — même piège que CardInspector (issue #89) : le
// lore verso doit masquer un stade mécaniquement inatteignable, pas juste
// afficher "Verrouillé" comme si c'était une question de temps.

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { CardFullscreen } from './CardFullscreen';
import type { Card } from '@/types';

afterEach(() => cleanup());

const CARD: Card = {
  id: 'card-1',
  status: 'HAND',
  type: 'FIRE',
  rarity: 'SR', // pas de holo — évite HoloTilt/gyroscope dans ces tests
  hp: 40,
  image_prompt_base: 'a base monster',
  name_base: 'Base',
  lore_base: 'Lore',
  attack_1_name: 'Frappe',
  attack_1_dmg: 20,
};

describe('CardFullscreen — lore du verso verrouillé sur la vraie progression (issue #89)', () => {
  it('projet de 6 quêtes au total (nv2 mécaniquement inatteignable) → pas de paragraphe nv2 au verso', async () => {
    render(
      <CardFullscreen
        card={{ ...CARD, lore_nv2: 'Lore Nv2 déjà écrit' }}
        questsCompleted={0}
        questsTotal={6}
        stage="base"
        onClose={() => {}}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));

    expect(screen.getByText('Verrouillé — atteins le niveau 1.')).toBeInTheDocument();
    expect(screen.queryByText('Verrouillé — atteins le niveau 2.')).not.toBeInTheDocument();
    expect(screen.queryByText('Lore Nv2 déjà écrit')).not.toBeInTheDocument();
  });

  it('projet de 3 quêtes au total (nv1 et nv2 inatteignables) → seul le lore de base au verso', async () => {
    render(
      <CardFullscreen card={CARD} questsCompleted={0} questsTotal={3} stage="base" onClose={() => {}} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));

    expect(screen.queryByText('Verrouillé — atteins le niveau 1.')).not.toBeInTheDocument();
    expect(screen.queryByText('Verrouillé — atteins le niveau 2.')).not.toBeInTheDocument();
  });

  it('4 quêtes complétées (Nv.1 débloqué, atteignable) → le vrai lore_nv1 s\'affiche au verso', async () => {
    render(
      <CardFullscreen
        card={{ ...CARD, lore_nv1: 'Lore Nv1 déjà écrit' }}
        questsCompleted={4}
        questsTotal={9}
        stage="nv1"
        onClose={() => {}}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));

    expect(screen.getAllByText('Lore Nv1 déjà écrit').length).toBeGreaterThan(0);
    expect(screen.queryByText('Verrouillé — atteins le niveau 1.')).not.toBeInTheDocument();
  });
});
