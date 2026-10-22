// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { EntreeShell } from './EntreeShell';

afterEach(() => cleanup());

/** Textes visibles : le dos de carte de la feuille accrochée (aria-hidden) répète la devise dans son lore. */
const visible = (text: string) => screen.queryAllByText(text).filter(el => !el.closest('[aria-hidden="true"]'));

describe('EntreeShell', () => {
  it('un seul logo, et la feuille accrochée est masquée aux technologies d’assistance', () => {
    const { container } = render(<EntreeShell><p>billet</p></EntreeShell>);
    expect(screen.getAllByTestId('logo')).toHaveLength(1);
    const hung = container.querySelector('[class*="_hung_"]');
    expect(hung).not.toBeNull();
    expect(hung).toHaveAttribute('aria-hidden', 'true');
    expect(hung!.querySelector('[data-testid="card-back"]')).not.toBeNull();
  });

  it('rend le billet dans la porte, après le vestibule, sous un RoomShell « entree »', () => {
    const { container } = render(<EntreeShell><p>billet</p></EntreeShell>);
    expect(container.querySelector('[data-salle="entree"]')).not.toBeNull();
    const wrap = screen.getByText('billet').closest('[class*="_ticketWrap_"]');
    expect(wrap).not.toBeNull();
  });

  it('ouvert : devise d’ouverture, couronne présente, horaires « de jour comme de nuit »', () => {
    const { container } = render(<EntreeShell><p>x</p></EntreeShell>);
    expect(visible('Le cabinet de tes projets, ouvert à toi seul.')).toHaveLength(1);
    expect(container.querySelector('[class*="_crown_"]')).not.toBeNull();
    expect(screen.getByText('de jour comme de nuit')).toBeInTheDocument();
  });

  it('fermé : devise « fermé », plus de couronne, réouverture avec le réseau', () => {
    const { container } = render(<EntreeShell closed><p>x</p></EntreeShell>);
    expect(visible('Le cabinet est fermé pour l’instant.')).toHaveLength(1);
    expect(visible('Le cabinet de tes projets, ouvert à toi seul.')).toHaveLength(0);
    expect(container.querySelector('[class*="_crown_"]')).toBeNull();
    expect(screen.getByText('réouverture avec le réseau')).toBeInTheDocument();
  });

  it('la zone d’air est montée (aria-hidden) et sous le contenu', () => {
    const { container } = render(<EntreeShell><p>x</p></EntreeShell>);
    const air = container.querySelector('[data-testid="salle-air"]');
    expect(air).toHaveAttribute('aria-hidden', 'true');
    expect(air!.querySelectorAll('[data-air]')).toHaveLength(3);
  });

  it('ne contient aucun titre : le h1 est celui du billet', () => {
    render(<EntreeShell><p>x</p></EntreeShell>);
    expect(screen.queryByRole('heading')).toBeNull();
  });
});
