// @vitest-environment jsdom
// components/profil/SessionSection.test.tsx — Déconnexion en fin de /profil (issue #189).

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/auth-actions', () => ({ signOut: vi.fn() }));

import { SessionSection } from './SessionSection';

afterEach(() => cleanup());

describe('SessionSection', () => {
  it('expose une région « Session »', () => {
    render(<SessionSection />);
    expect(screen.getByRole('region', { name: 'Session' })).toBeInTheDocument();
  });

  it('rend un bouton « Se déconnecter » dans un formulaire', () => {
    render(<SessionSection />);
    const button = screen.getByRole('button', { name: 'Se déconnecter' });
    expect(button).toHaveAttribute('type', 'submit');
    expect(button.closest('form')).not.toBeNull();
  });
});
