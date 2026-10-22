// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Billet } from './Billet';

afterEach(() => cleanup());

describe('Billet', () => {
  it('login : pas de tampon, talon masqué aux technologies d’assistance', () => {
    const { container } = render(<Billet kind="login"><p>contenu</p></Billet>);
    expect(container.querySelector('[class*="_stub_"]')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('[class*="_stamp_"]')).toBeNull();
    expect(container.querySelector('[class*="_ticket_"]')!.className).not.toMatch(/_torn_/);
  });

  it('login-loading : COMPOSTÉ dans un élément aria-hidden, billet déchiré', () => {
    const { container } = render(<Billet kind="login-loading"><p>contenu</p></Billet>);
    const stamp = screen.getByText('COMPOSTÉ');
    expect(stamp.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(container.querySelector('div[class*="_ticket_"]')!.className).toMatch(/_torn_/);
  });

  it('rend les enfants dans le corps, hors aria-hidden, et deux grains de papier', () => {
    const { container } = render(<Billet kind="forgot"><p>contenu</p></Billet>);
    const child = screen.getByText('contenu');
    expect(child.closest('[aria-hidden="true"]')).toBeNull();
    expect(child.closest('[class*="_tBody_"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-grain="paper"]')).toHaveLength(2);
  });

  it('offline : tampon FERMÉ', () => {
    render(<Billet kind="offline"><p>x</p></Billet>);
    expect(screen.getByText('FERMÉ')).toBeInTheDocument();
  });
});
