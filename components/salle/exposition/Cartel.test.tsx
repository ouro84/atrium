// @vitest-environment jsdom
// components/salle/exposition/Cartel.test.tsx
// Cartel de l'Exposition (#190) : case de coche sans inspecteur, menu « ⋯ » (Remiser = menuitem),
// carte assoupie, badge Dodojo, traits de progression, carte retenue sans menu ni case.
// L'`ariaLabel` d'entrée de QuestActionsMenu est testé par 0c (QuestActionsMenu.test.tsx).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Cartel, type CartelProps } from './Cartel';
import type { NextQuestRow } from '@/components/salle/exposition/NextQuestsSheet';

afterEach(cleanup);

const row: NextQuestRow = {
  cardId: 'a',
  projectLabel: 'Refaire le garage',
  action: { kind: 'quest', questId: 'q1', label: 'Étape 1' },
  badges: [],
};

function renderCartel(overrides: Partial<CartelProps> = {}) {
  const props: CartelProps = {
    cardId: 'a',
    cardName: 'Alpha',
    projectTitle: 'Refaire le garage',
    type: 'FIRE',
    row,
    completed: 2,
    total: 5,
    dormant: false,
    pending: false,
    pulseKey: 0,
    onCheck: vi.fn(),
    onRemiser: vi.fn(),
    onOpen: vi.fn(),
    ...overrides,
  };
  const view = render(<Cartel {...props} />);
  return { props, ...view };
}

describe('Cartel', () => {
  it('(a) la case coche la prochaine quête', () => {
    const { props } = renderCartel();
    fireEvent.click(screen.getByRole('button', { name: 'Cocher « Étape 1 » — Refaire le garage' }));
    expect(props.onCheck).toHaveBeenCalledWith(row);
  });

  it('(a) pending : aria-disabled, jamais disabled, clic inerte', () => {
    const { props } = renderCartel({ pending: true });
    const check = screen.getByRole('button', { name: /^Cocher/ });
    expect(check).toHaveAttribute('aria-disabled', 'true');
    expect(check).not.toBeDisabled();
    fireEvent.click(check);
    expect(props.onCheck).not.toHaveBeenCalled();
  });

  it('(b) sans titre de projet, le nom de la carte n’est écrit nulle part', () => {
    renderCartel({ projectTitle: null });
    expect(screen.queryByText('Alpha')).toBeNull();
    expect(screen.queryByText('Refaire le garage')).toBeNull();
  });

  it('(b) avec titre, il est rendu une fois', () => {
    renderCartel();
    expect(screen.getAllByText('Refaire le garage')).toHaveLength(1);
  });

  it('(c) menu : Ouvrir la fiche et Remiser (menuitem), jamais Supprimer', () => {
    const { props } = renderCartel();
    fireEvent.click(screen.getByRole('button', { name: 'Actions : Alpha' }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: 'Remiser Alpha' })).toHaveTextContent('Remiser');
    expect(screen.queryByRole('button', { name: /Supprimer/ })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: /Supprimer/ })).toBeNull();

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Remiser Alpha' }));
    expect(props.onRemiser).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Actions : Alpha' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ouvrir la fiche' }));
    expect(props.onOpen).toHaveBeenCalledTimes(1);
  });

  it('(d) assoupie : mention de la lampe éteinte, jamais « Assoupie »', () => {
    renderCartel({ dormant: true });
    expect(screen.getByText('Lampe éteinte · une quête la rallume')).toBeInTheDocument();
    expect(screen.queryByText(/Assoupie/)).toBeNull();
    expect(screen.queryByText('Prochaine quête')).toBeNull();
  });

  it('(d) non assoupie : Prochaine quête', () => {
    renderCartel();
    expect(screen.getByText('Prochaine quête')).toBeInTheDocument();
  });

  it('(e) badge Dans Dodojo rendu, badge dormant ignoré', () => {
    renderCartel({
      row: {
        ...row,
        badges: [
          { id: 'dormant', label: 'Assoupie · 21 j' },
          { id: 'dodojo', label: 'Dans Dodojo' },
        ],
      },
    });
    expect(screen.getByText('Dans Dodojo')).toBeInTheDocument();
    expect(screen.queryByText(/Assoupie/)).toBeNull();
  });

  it('(f) traits : un par quête, les cochées allumées, bloc aria-hidden, 15 accepté', () => {
    const { container } = renderCartel({ completed: 2, total: 5 });
    const ticks = container.querySelectorAll('[data-tick]');
    expect(ticks).toHaveLength(5);
    expect([...ticks].filter(t => t.getAttribute('data-on') === 'true')).toHaveLength(2);
    expect(ticks[0].parentElement).toHaveAttribute('aria-hidden', 'true');
    cleanup();
    const big = renderCartel({ completed: 7, total: 15 });
    expect(big.container.querySelectorAll('[data-tick]')).toHaveLength(15);
  });

  it('(f) la pulsation marque le dernier trait allumé', () => {
    const { container } = renderCartel({ completed: 2, total: 5, pulseKey: 1 });
    const just = container.querySelectorAll('[data-just="true"]');
    expect(just).toHaveLength(1);
    expect(just[0]).toBe(container.querySelectorAll('[data-tick]')[1]);
  });

  it('(g) carte retenue : ni case ni menu', () => {
    renderCartel({ row: null, retained: true });
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('(g) sans prochaine quête (row null) mais non retenue : le menu ⋯ reste, pas de case', () => {
    renderCartel({ row: null });
    expect(screen.queryByRole('button', { name: /^Cocher/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Actions : Alpha' })).toBeInTheDocument();
  });

  it('(h) sous-étape : la quête parente suit le libellé', () => {
    renderCartel({
      row: { ...row, action: { kind: 'step', questId: 'q1', stepId: 's1', label: 'Sous-étape 1', questTitle: 'Étape 1' } },
    });
    expect(screen.getByText(/Sous-étape 1/)).toBeInTheDocument();
    expect(screen.getByText(/· Étape 1/)).toBeInTheDocument();
  });
});
