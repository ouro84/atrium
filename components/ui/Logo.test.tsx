// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Logo } from './Logo';

afterEach(() => cleanup());

describe('Logo', () => {
  it('rend un SVG décoratif (aria-hidden) par défaut, sans rôle accessible', () => {
    render(<Logo />);
    const svg = screen.getByTestId('logo');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).not.toHaveAttribute('role');
  });

  it('expose role=img et aria-label "Atrium" quand decorative=false', () => {
    render(<Logo decorative={false} />);
    expect(screen.getByRole('img', { name: 'Atrium' })).toBeInTheDocument();
  });

  it('applique size et className', () => {
    render(<Logo size={48} className="text-primary" />);
    const svg = screen.getByTestId('logo');
    expect(svg).toHaveAttribute('width', '48');
    expect(svg).toHaveAttribute('height', '48');
    expect(svg).toHaveClass('text-primary');
  });
});
