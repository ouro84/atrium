// @vitest-environment jsdom
// components/ui/Field.test.tsx
// Primitives de champ (#187) : Field (label, aide, erreur reliés), Input / Select /
// Textarea (44 px, 16 px sous md), CheckboxField (zone de tap de 44 px).

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { Field, Input, Select, Textarea, CheckboxField } from './Field';

afterEach(() => cleanup());

describe('Field', () => {
  it('relie le label à l’Input (getByLabelText)', () => {
    render(<Field label="Email">{control => <Input {...control} type="email" />}</Field>);
    expect(screen.getByLabelText('Email')).toBeInstanceOf(HTMLInputElement);
  });

  it('aide et erreur : aria-describedby contient les deux ids, aria-invalid, erreur annoncée', () => {
    render(
      <Field label="Email" hint="Ton adresse pro" error="Adresse invalide">
        {control => <Input {...control} />}
      </Field>
    );
    const input = screen.getByLabelText('Email');
    const hint = screen.getByText('Ton adresse pro');
    const error = screen.getByText('Adresse invalide');
    const describedBy = (input.getAttribute('aria-describedby') ?? '').split(' ');
    expect(describedBy).toContain(hint.id);
    expect(describedBy).toContain(error.id);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(error).toHaveAttribute('role', 'alert');
  });

  it('sans erreur : pas d’aria-invalid ; sans aide ni erreur : pas d’aria-describedby', () => {
    render(<Field label="Nom">{control => <Input {...control} />}</Field>);
    const input = screen.getByLabelText('Nom');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });

  it('id explicite conservé', () => {
    render(
      <Field label="Nom" id="mon-champ">
        {control => <Input {...control} />}
      </Field>
    );
    expect(screen.getByLabelText('Nom')).toHaveAttribute('id', 'mon-champ');
  });

  it('deux Field ont des ids distincts', () => {
    render(
      <>
        <Field label="A">{control => <Input {...control} />}</Field>
        <Field label="B">{control => <Input {...control} />}</Field>
      </>
    );
    expect(screen.getByLabelText('A').id).not.toBe(screen.getByLabelText('B').id);
  });
});

describe('Input / Select / Textarea', () => {
  it('44 px et 16 px sous md', () => {
    render(
      <>
        <Input aria-label="i" />
        <Select aria-label="s">
          <option>a</option>
        </Select>
        <Textarea aria-label="t" />
      </>
    );
    for (const name of ['i', 's', 't']) {
      const el = screen.getByLabelText(name);
      expect(el.className).toContain('min-h-11');
      expect(el.className).toContain('text-base');
      expect(el.className).toContain('md:text-sm');
      expect(el.className).toContain('border-border-input');
      expect(el.className).toContain('bg-surface');
    }
    expect(screen.getByLabelText('t').className).toContain('py-2');
  });

  it('tone="inline" donne bg-void', () => {
    render(<Input aria-label="i" tone="inline" />);
    expect(screen.getByLabelText('i').className).toContain('bg-void');
    expect(screen.getByLabelText('i').className).not.toContain('bg-surface');
  });

  it('transmet la ref et className en dernier', () => {
    const ref = { current: null as HTMLInputElement | null };
    render(<Input aria-label="i" ref={ref} className="extra" />);
    expect(ref.current).toBe(screen.getByLabelText('i'));
    expect(ref.current?.className.endsWith('extra')).toBe(true);
  });
});

describe('CheckboxField', () => {
  it('cochable par clic sur son libellé, zone de tap de 44 px', async () => {
    const onChange = vi.fn();
    render(<CheckboxField label="Poncer" onChange={onChange} />);
    await userEvent.click(screen.getByText('Poncer'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('checkbox', { name: 'Poncer' })).toBeChecked();
    expect(screen.getByText('Poncer').closest('label')?.className).toContain('min-h-11');
  });

  it('la case garde sa taille visuelle', () => {
    render(<CheckboxField label="Poncer" />);
    const box = screen.getByRole('checkbox', { name: 'Poncer' });
    expect(box.className).toContain('h-4');
    expect(box.className).toContain('w-4');
    expect(box.className).toContain('accent-primary');
  });
});
