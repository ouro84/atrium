// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ProfilToc } from './ProfilToc';
import { PROFIL_SECTIONS, feuilletAnchor } from './profil-sections';

afterEach(() => cleanup());

describe('ProfilToc', () => {
  it('nav « Sommaire du carnet » : six liens, nom accessible = titre seul, ordre de la table', () => {
    render(<ProfilToc />);
    const nav = screen.getByRole('navigation', { name: 'Sommaire du carnet' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l, i) => l.textContent?.slice(PROFIL_SECTIONS[i].numeral.length))).toEqual(PROFIL_SECTIONS.map(s => s.title));
    PROFIL_SECTIONS.forEach((s, i) => {
      expect(within(nav).getByRole('link', { name: s.title })).toBe(links[i]);
      expect(links[i]).toHaveAttribute('href', `#${feuilletAnchor(s.headingId)}`);
    });
  });

  it('le numéro romain est aria-hidden', () => {
    render(<ProfilToc />);
    const nav = screen.getByRole('navigation', { name: 'Sommaire du carnet' });
    for (const s of PROFIL_SECTIONS) {
      const numeral = within(nav).getByText(s.numeral, { selector: 'b' });
      expect(numeral).toHaveAttribute('aria-hidden', 'true');
    }
  });
});
