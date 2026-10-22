// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ProfilSkeleton } from './ProfilSkeleton';

afterEach(() => cleanup());

describe('ProfilSkeleton (#196, PR 5)', () => {
  it('annonce le chargement en role=status et garde le h1 « Profil »', () => {
    render(<ProfilSkeleton />);
    expect(screen.getByRole('status')).toHaveTextContent('Chargement du profil…');
    expect(screen.getByRole('heading', { level: 1, name: 'Profil' })).toBeInTheDocument();
  });

  it('le carnet est occupé (aria-busy), sans bouton ni zone d’air', () => {
    const { container } = render(<ProfilSkeleton />);
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(container.querySelector('[data-air]')).toBeNull();
    expect(screen.queryByTestId('salle-air')).not.toBeInTheDocument();
  });

  it('un carnet à toile et des feuillets de papier vides', () => {
    const { container } = render(<ProfilSkeleton />);
    expect(container.querySelectorAll('[data-grain="cloth"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-grain="paper"]').length).toBeGreaterThanOrEqual(1);
  });

  it('le role=status n’est pas dans le conteneur aria-busy (sinon il n’est pas annoncé)', () => {
    render(<ProfilSkeleton />);
    expect(screen.getByRole('status').closest('[aria-busy="true"]')).toBeNull();
  });
});

