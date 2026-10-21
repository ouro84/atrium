// @vitest-environment jsdom
// components/salle/RoomShell.test.tsx
// Enveloppe des salles (Cabinet des feuilles, PR 0b ; spec §6) : remplace les copies du wrapper
// de page, garde `max-w-page` (e2e/responsive.spec.ts lit `main .max-w-page`) et pose l'air en
// premier enfant, sous le contenu (contexte d'empilement isolé).

import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import { RoomShell, ROOM_SHELL_CLASSES } from './RoomShell';
import type { AirZone } from './Air';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const leaves: AirZone = {
  layer: 'leaves', x: 'calc(100% - 640px)', y: '70px', w: '600px', h: '432px', lo: 0.05, hi: 0.34, period: 7.1, delay: 1.8,
  mobile: { x: 'calc(100% - 330px)', y: '60px', w: '340px', h: '245px' },
};

describe('RoomShell', () => {
  it('garde max-w-page (e2e/responsive.spec.ts:127 lit main .max-w-page) et pose data-salle', () => {
    const { container } = render(<RoomShell salle="reserve"><p>x</p></RoomShell>);
    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveClass('max-w-page', 'mx-auto', 'isolate', 'relative');
    expect(root).toHaveAttribute('data-salle', 'reserve');
    expect(root.className).toBe(ROOM_SHELL_CLASSES);
  });

  it('sans air : les enfants sont les enfants directs', () => {
    const { container } = render(<RoomShell salle="exposition"><p>x</p></RoomShell>);
    const root = container.firstElementChild as HTMLElement;
    expect([...root.children].map(e => e.tagName)).toEqual(['P']);
  });

  it('air vide : aucune couche', () => {
    const { container } = render(<RoomShell salle="pantheon" air={[]}><p>x</p></RoomShell>);
    expect((container.firstElementChild as HTMLElement).children).toHaveLength(1);
  });

  it('avec air : la couche d’air précède le contenu', () => {
    const { container } = render(<RoomShell salle="reserve" air={[leaves]}><p>x</p></RoomShell>);
    const root = container.firstElementChild as HTMLElement;
    expect(root.firstElementChild).toBe(screen.getByTestId('salle-air'));
    expect(root.children).toHaveLength(2);
  });
});
