// @vitest-environment jsdom
// Ordre des sections et un seul CTA primaire par section (#196).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/profile-actions', () => ({ updateProfile: vi.fn(), updatePassword: vi.fn() }));
vi.mock('@/lib/referentiels-actions', () => ({
  createCategory: vi.fn(),
  toggleCategoryActive: vi.fn(),
  deleteCategory: vi.fn(),
}));
vi.mock('@/lib/theme-actions', () => ({ setTheme: vi.fn() }));
vi.mock('@/lib/dodojo-actions', () => ({
  connectDodojo: vi.fn(),
  disconnectDodojo: vi.fn(),
  syncDodojoNow: vi.fn(),
}));
vi.mock('@/lib/auth-actions', () => ({ signOut: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { ProfilLayout } from './ProfilLayout';
import { IdentiteClient } from './IdentiteClient';
import { StatsClient } from './StatsClient';
import { ThemeSetting } from './ThemeSetting';
import { ReferentielsClient } from './ReferentielsClient';
import { DodojoClient } from './DodojoClient';
import { isPrimary } from './test-helpers';
import type { Category } from '@/types';

afterEach(() => cleanup());

const CATEGORIES: Category[] = [
  { id: 'cat-1', user_id: 'user-1', name: 'Bricolage', element: 'EARTH', is_active: true },
];

function renderLayout(dodojoStatus: 'absent' | 'connected' | 'reconnect' = 'absent') {
  return render(
    <ProfilLayout
      identite={<IdentiteClient email="a@b.c" createdAt="2026-01-15T00:00:00.000Z" firstName="" lastName="" />}
      stats={
        <StatsClient
          stats={{
            totalCreated: 1,
            totalArchived: 1,
            totalHours: 2,
            byRarity: { SR: 1, SSR: 0, UR: 0, LR: 0 },
            byCategory: [{ category: 'Bricolage', count: 1 }],
          }}
        />
      }
      apparence={<ThemeSetting initialTheme="auto" />}
      categories={<ReferentielsClient initialCategories={CATEGORIES} />}
      dodojo={<DodojoClient status={dodojoStatus} oauthError={false} dodojoUrl="https://dodojo.vercel.app" />}
    />,
  );
}

describe('ProfilLayout (#196)', () => {
  it('six sections, h2 dans l’ordre Identité → Session', () => {
    renderLayout();
    const titles = screen
      .getAllByRole('heading', { level: 2 })
      .map(h => h.textContent);
    expect(titles).toEqual(['Identité', 'Statistiques', 'Apparence', 'Catégories', 'Dodojo', 'Session']);
  });

  it('le h1 « Profil » reste unique', () => {
    renderLayout();
    expect(screen.getAllByRole('heading', { level: 1 }).map(h => h.textContent)).toEqual(['Profil']);
  });

  it.each(['absent', 'connected', 'reconnect'] as const)('au plus un bouton primaire par section (Dodojo %s)', status => {
    renderLayout(status);
    for (const name of ['Identité', 'Statistiques', 'Apparence', 'Catégories', 'Dodojo', 'Session']) {
      const region = screen.getByRole('region', { name });
      const primaries = within(region).queryAllByRole('button').filter(isPrimary);
      expect(primaries.length, `section ${name}`).toBeLessThanOrEqual(1);
    }
  });
});
