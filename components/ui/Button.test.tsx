// @vitest-environment jsdom
// components/ui/Button.test.tsx
// Primitive Button (#187) : variantes, ton, type="button" par défaut, désactivé.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { Button, buttonClasses } from './Button';
import { stripComments } from '@/lib/__tests__/css-blocks';

afterEach(() => cleanup());

describe('buttonClasses', () => {
  it('défaut : primaire de 44 px', () => {
    const classes = buttonClasses();
    expect(classes).toContain('bg-primary');
    expect(classes).toContain('min-h-11');
    expect(classes).toContain('text-on-primary');
  });

  it('secondary, danger', () => {
    expect(buttonClasses({ variant: 'secondary' })).toContain('border-surface-raised');
    expect(buttonClasses({ variant: 'secondary' })).not.toContain('bg-primary');
    expect(buttonClasses({ variant: 'danger' })).toContain('bg-danger');
    expect(buttonClasses({ variant: 'danger' })).toContain('text-on-danger');
  });

  it('quiet + danger : survol danger, pas de fond primaire', () => {
    const classes = buttonClasses({ variant: 'quiet', tone: 'danger' });
    expect(classes).toContain('hover:text-danger');
    expect(classes).not.toContain('bg-primary');
  });

  it('quiet : ton neutre par défaut, ton primary', () => {
    expect(buttonClasses({ variant: 'quiet' })).toContain('text-muted');
    expect(buttonClasses({ variant: 'quiet', tone: 'primary' })).toContain('text-primary');
    expect(buttonClasses({ variant: 'quiet', tone: 'primary' })).toContain('hover:bg-primary/10');
  });

  it('le ton est ignoré hors quiet', () => {
    expect(buttonClasses({ variant: 'primary', tone: 'danger' })).not.toContain('hover:text-danger');
  });

  it('fullWidth ajoute w-full', () => {
    expect(buttonClasses({ fullWidth: true })).toContain('w-full');
    expect(buttonClasses()).not.toContain('w-full');
  });

  it('className est ajoutée en dernier', () => {
    expect(buttonClasses({ className: 'mt-4' }).endsWith('mt-4')).toBe(true);
  });
});

describe('Button', () => {
  it('type="button" par défaut (ne soumet pas un formulaire)', () => {
    render(<Button>OK</Button>);
    expect(screen.getByRole('button', { name: 'OK' })).toHaveAttribute('type', 'button');
  });

  it('un bouton sans type dans un formulaire ne soumet pas', async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button>Annuler</Button>
      </form>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('type="submit" est conservé et soumet', async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit">Envoyer</Button>
      </form>
    );
    const button = screen.getByRole('button', { name: 'Envoyer' });
    expect(button).toHaveAttribute('type', 'submit');
    await userEvent.click(button);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('disabled : clic sans effet, apparence désactivée', async () => {
    const onClick = vi.fn();
    render(
      <Button disabled aria-busy onClick={onClick}>
        En cours
      </Button>
    );
    const button = screen.getByRole('button', { name: 'En cours' });
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    // L'état indisponible n'est plus une opacité (spec salles §6 : « jamais l'opacité seule ») :
    // il est dessiné par Button.module.css.
    expect(button.className).toMatch(/_button_/);
  });

  it('aria-disabled reste aria-disabled (pas de disabled ajouté)', () => {
    render(<Button aria-disabled="true">Exposer</Button>);
    const b = screen.getByRole('button', { name: 'Exposer' });
    expect(b).toHaveAttribute('aria-disabled', 'true');
    expect(b).not.toBeDisabled();
  });

  it('locked : cadenas décoratif, nom accessible inchangé', () => {
    render(
      <Button locked aria-disabled="true">
        Exposer
      </Button>
    );
    const b = screen.getByRole('button', { name: 'Exposer' });
    expect(b).toHaveAttribute('data-locked');
    expect(b.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(b).not.toBeDisabled();
  });

  it('sans locked : ni cadenas ni data-locked', () => {
    render(<Button>Exposer</Button>);
    const b = screen.getByRole('button', { name: 'Exposer' });
    expect(b).not.toHaveAttribute('data-locked');
    expect(b.querySelector('svg')).toBeNull();
  });

  it('transmet la ref et les attributs', () => {
    const ref = { current: null as HTMLButtonElement | null };
    render(
      <Button ref={ref} aria-label="Fermer" className="extra">
        ×
      </Button>
    );
    expect(ref.current).toBe(screen.getByRole('button', { name: 'Fermer' }));
    expect(ref.current?.className.endsWith('extra')).toBe(true);
  });
});

describe('Button.module.css', () => {
  const css = stripComments(readFileSync(join(process.cwd(), 'components', 'ui', 'Button.module.css'), 'utf8'));

  it('indisponible dessiné : disabled hors aria-busy ET aria-disabled, filet en tirets, opacité pleine', () => {
    expect(css).toMatch(/:disabled:not\(\[aria-busy=['"]true['"]\]\)/);
    expect(css).toMatch(/\[aria-disabled=['"]true['"]\]/);
    expect(css).toContain('border: 1px dashed var(--color-border-input)');
    expect(css).toMatch(/opacity:\s*1\b/);
    expect(css).not.toMatch(/opacity:\s*0?\.\d/);
  });

  it('aria-busy garde un curseur de progression', () => {
    expect(css).toMatch(/\[aria-busy=['"]true['"]\][^{]*\{[^}]*cursor:\s*progress/);
  });

  it('jetons seulement', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|oklch\(|rgb\(|\bwhite\b|\bblack\b/i);
  });
});
