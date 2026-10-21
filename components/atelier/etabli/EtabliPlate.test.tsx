// @vitest-environment jsdom
// components/atelier/etabli/EtabliPlate.test.tsx
// La plaque témoin de l'établi (issue #194, PR c) : présentationnelle, pilotée par ses props.
// jsdom n'évalue pas les media queries : on vérifie la structure, les noms et les états,
// jamais une visibilité CSS.

import { createRef } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { EtabliPlate, ETABLI_FORM_ID } from './EtabliPlate';

type PlateProps = Parameters<typeof EtabliPlate>[0];

function renderPlate(extra: Partial<PlateProps> = {}) {
  const props: PlateProps = {
    title: '',
    onTitleChange: vi.fn(),
    titleError: null,
    typeLabel: null,
    typeKey: null,
    rarity: '',
    pv: null,
    family: '',
    register: '',
    compact: false,
    onExpand: vi.fn(),
    titleRef: createRef<HTMLTextAreaElement>(),
    ...extra,
  };
  const utils = render(<EtabliPlate {...props} />);
  return { ...utils, props };
}

const plateOf = (container: HTMLElement) => container.querySelector('[data-etabli-plate]') as HTMLElement;
const windowOf = (container: HTMLElement) => container.querySelector('[data-part="window"]') as HTMLElement;

describe('EtabliPlate', () => {
  afterEach(cleanup);

  it('sans type : la pastille pointillée « type à venir »', () => {
    const { container } = renderPlate();
    expect(screen.getByText('type à venir')).toBeInTheDocument();
    expect(container.querySelector('[data-part="type"]')).toBeNull();
  });

  it('avec un type : la pastille porte son nom et sa couleur', () => {
    const { container } = renderPlate({ typeLabel: 'Feu', typeKey: 'FIRE' });
    const pill = container.querySelector('[data-part="type"]') as HTMLElement;
    expect(pill).toHaveTextContent('Feu');
    expect(pill.getAttribute('data-type')).toBe('FIRE');
    expect(screen.queryByText('type à venir')).toBeNull();
  });

  it('PV : « 60 PV » une fois la durée donnée, « — PV » sinon', () => {
    renderPlate({ pv: 60 });
    expect(screen.getByText('60 PV')).toBeInTheDocument();
    cleanup();
    renderPlate({ pv: null });
    expect(screen.getByText('— PV')).toBeInTheDocument();
    expect(screen.getByText('au choix')).toBeInTheDocument();
  });

  it('rareté : data-rar sur la plaque et le sigle gravé dans la fenêtre', () => {
    const { container } = renderPlate({ rarity: 'LR' });
    expect(plateOf(container).getAttribute('data-rar')).toBe('LR');
    expect(windowOf(container)).toHaveTextContent('LR');
  });

  it('rareté libre : pas de data-rar, aucun sigle', () => {
    const { container } = renderPlate();
    expect(plateOf(container).hasAttribute('data-rar')).toBe(false);
    expect(container.querySelector('[data-part="rarity"]')).toBeNull();
  });

  it('créature : la famille et le registre frappent deux glyphes dans la fenêtre', () => {
    const { container } = renderPlate({ family: 'animal-fantastique', register: 'noble' });
    expect(windowOf(container).querySelectorAll('svg')).toHaveLength(2);
    expect(screen.queryByText('créature au choix de l’Atelier')).toBeNull();
  });

  it('créature libre : aucun glyphe, l’invite « créature au choix de l’Atelier »', () => {
    const { container } = renderPlate();
    expect(windowOf(container).querySelectorAll('svg')).toHaveLength(0);
    expect(screen.getByText('créature au choix de l’Atelier')).toBeInTheDocument();
  });

  it('le titre est un vrai textarea « Titre du projet », requis, 80 caractères, rattaché au formulaire', () => {
    const { props } = renderPlate({ title: 'Monter' });
    const title = screen.getByRole('textbox', { name: 'Titre du projet' });
    expect(title.tagName).toBe('TEXTAREA');
    expect(title).toHaveAttribute('maxlength', '80');
    expect(title).toBeRequired();
    expect(title).toHaveAttribute('form', ETABLI_FORM_ID);
    expect(ETABLI_FORM_ID).toBe('etabli-form');
    expect(title).toHaveValue('Monter');
    expect(title).toHaveAttribute('placeholder', 'ex : Monter une cuisine IKEA');
    fireEvent.change(title, { target: { value: 'Monter une cuisine' } });
    expect(props.onTitleChange).toHaveBeenCalledWith('Monter une cuisine');
  });

  it('titre long : la plaque passe au pas de police réduit (data-long)', () => {
    const long = 'Rénover entièrement la salle de bains du premier étage avec douche italienne';
    expect(long.length).toBeGreaterThan(40);
    renderPlate({ title: long });
    expect(screen.getByRole('textbox', { name: 'Titre du projet' })).toHaveAttribute('data-long');
    cleanup();
    renderPlate({ title: 'Monter une cuisine IKEA' });
    expect(screen.getByRole('textbox', { name: 'Titre du projet' })).not.toHaveAttribute('data-long');
  });

  it('titleRef reçoit le textarea du titre', () => {
    const titleRef = createRef<HTMLTextAreaElement>();
    renderPlate({ titleRef });
    expect(titleRef.current).toBe(screen.getByRole('textbox', { name: 'Titre du projet' }));
  });

  it('erreur du titre : annoncée en role="alert", champ invalide et décrit par le message', () => {
    renderPlate({ titleError: 'Donne un titre au projet.' });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Donne un titre au projet.');
    const title = screen.getByRole('textbox', { name: 'Titre du projet' });
    expect(title).toHaveAttribute('aria-invalid', 'true');
    expect(title.getAttribute('aria-describedby')).toBe(alert.id);
  });

  it('sans erreur : aucune alerte, champ valide', () => {
    renderPlate();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Titre du projet' })).not.toHaveAttribute('aria-invalid');
  });

  it('Entrée dans le titre soumet le formulaire du bon (sans saut de ligne)', () => {
    const onSubmit = vi.fn((e: SubmitEvent) => e.preventDefault());
    const form = document.createElement('form');
    form.id = ETABLI_FORM_ID;
    form.noValidate = true; // comme le bon : la validation est celle de l'établi
    form.addEventListener('submit', onSubmit);
    document.body.appendChild(form);
    try {
      renderPlate();
      const title = screen.getByRole('textbox', { name: 'Titre du projet' });
      const notPrevented = fireEvent.keyDown(title, { key: 'Enter' });
      expect(notPrevented).toBe(false);
      expect(onSubmit).toHaveBeenCalledTimes(1);
    } finally {
      form.remove();
    }
  });

  it('vignette (compact) : le bouton « Agrandir la plaque pour modifier le titre » appelle onExpand', () => {
    const { props, container } = renderPlate({ compact: true, title: 'Monter une cuisine IKEA' });
    expect(container.firstElementChild).toHaveAttribute('data-compact');
    const expand = screen.getByRole('button', { name: 'Agrandir la plaque pour modifier le titre' });
    expect(expand).toHaveTextContent('Monter une cuisine IKEA');
    expect(expand).toHaveAccessibleName('Agrandir la plaque pour modifier le titre');
    expect(expand).toHaveAccessibleDescription('Monter une cuisine IKEA');
    fireEvent.click(expand);
    expect(props.onExpand).toHaveBeenCalledTimes(1);
  });

  it('vignette sans titre : le miroir dit « sans titre »', () => {
    renderPlate({ compact: true });
    expect(screen.getByRole('button', { name: 'Agrandir la plaque pour modifier le titre' })).toHaveTextContent('sans titre');
  });

  it('plaque grande : pas de bouton miroir', () => {
    const { container } = renderPlate();
    expect(container.firstElementChild).not.toHaveAttribute('data-compact');
    expect(screen.queryByRole('button', { name: 'Agrandir la plaque pour modifier le titre' })).toBeNull();
  });

  it('consignes ouvertes : la plaque montre où se gravent les réponses (data-opts)', () => {
    const { container } = renderPlate({ optionsOpen: true });
    expect(container.firstElementChild).toHaveAttribute('data-opts');
    expect(windowOf(container)).toHaveTextContent('famille · registre');
  });

  it('le cartel annoncé suit la catégorie et la rareté', () => {
    const { container, rerender, props } = renderPlate();
    const pre = () => container.querySelector('[data-part="precartel"]') as HTMLElement;
    expect(pre()).toHaveTextContent('le cartel dira');
    expect(pre()).toHaveTextContent('le type, dès la catégorie choisie');
    rerender(<EtabliPlate {...props} rarity="LR" />);
    expect(pre()).toHaveTextContent('LR — Maîtrise rare · type à venir');
    rerender(<EtabliPlate {...props} typeLabel="Feu" typeKey="FIRE" />);
    expect(pre()).toHaveTextContent('Feu');
    rerender(<EtabliPlate {...props} typeLabel="Feu" typeKey="FIRE" rarity="LR" />);
    expect(pre()).toHaveTextContent('LR — Maîtrise rare · Feu');
    expect(pre()).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('EtabliPlate — plaque de passation (still)', () => {
  afterEach(cleanup);

  it('aucun contrôle : le titre gravé est un texte, ni textarea, ni miroir, ni cartel annoncé', () => {
    const { container } = renderPlate({ still: true, title: '  Monter une cuisine IKEA  ', typeLabel: 'Feu', typeKey: 'FIRE', rarity: 'LR' });
    expect(container.querySelector('textarea')).toBeNull();
    expect(container.querySelector('button')).toBeNull();
    expect(container.querySelector('[data-part="precartel"]')).toBeNull();
    expect(container.querySelector('[data-part="still-title"]')).toHaveTextContent(/^Monter une cuisine IKEA$/);
    // Les marques restent : pastille, rareté.
    expect(container.querySelector('[data-part="type"]')).toHaveTextContent('Feu');
    expect(container.querySelector('[data-part="rarity"]')).toHaveTextContent('LR');
  });

  it('les invites de saisie tombent (PV libres, créature au choix, consigne du titre)', () => {
    const { container } = renderPlate({ still: true, title: 'Etagère' });
    expect(container).not.toHaveTextContent('— PV');
    expect(container).not.toHaveTextContent('créature au choix');
    expect(container).not.toHaveTextContent('Titre du projet');
  });

  it('PV donnés : ils restent frappés', () => {
    const { container } = renderPlate({ still: true, title: 'Etagère', pv: 60 });
    expect(container).toHaveTextContent('60 PV');
  });
});
