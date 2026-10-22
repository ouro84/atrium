// @vitest-environment jsdom
// components/atelier/etabli/EtabliSheet.test.tsx
// Le bon de gravure de l'établi (issue #194, PR c) : un vrai formulaire contrôlé, sans réseau.
// jsdom n'évalue pas les media queries : structure, noms et états seulement.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { CardType, Category } from '@/types';
import type { EtabliFields } from '@/lib/atelier/etabli';
import { EtabliSheet } from './EtabliSheet';
import { ETABLI_FORM_ID } from './EtabliPlate';

const cat = (name: string, element: CardType): Category => ({
  id: `cat-${name}`, user_id: 'u1', name, element, is_active: true,
});

const CATEGORIES: Category[] = [
  cat('Tech', 'LIGHTNING'), cat('Bricolage', 'METAL'), cat('Jardinage', 'PLANT'),
  cat('Cuisine', 'FIRE'), cat('Sport', 'EARTH'), cat('Voyage', 'WATER'),
];

const EMPTY: EtabliFields = {
  title: '', category: '', rarity: '', hoursRaw: '', comment: '', family: '', register: '',
};

type SheetProps = Parameters<typeof EtabliSheet>[0];

function renderSheet(extra: Partial<SheetProps> = {}, values: Partial<EtabliFields> = {}) {
  const props: SheetProps = {
    categories: CATEGORIES,
    values: { ...EMPTY, ...values },
    onChange: vi.fn(),
    optionsOpen: false,
    onToggleOptions: vi.fn(),
    need: '',
    needAlert: false,
    categoryError: null,
    submitError: null,
    onSubmit: vi.fn(),
    busy: false,
    ...extra,
  };
  const utils = render(<EtabliSheet {...props} />);
  return { ...utils, props };
}

const group = (name: string) => screen.getByRole('group', { name });

describe('EtabliSheet', () => {
  afterEach(cleanup);

  it('rend le <form> du bon, nommé « Bon de gravure », d’id etabli-form', () => {
    renderSheet();
    const form = screen.getByRole('form', { name: 'Bon de gravure' });
    expect(form.tagName).toBe('FORM');
    expect(form.id).toBe(ETABLI_FORM_ID);
    expect(form).toHaveAttribute('novalidate');
  });

  it('groupe « Catégorie » : un radio par catégorie, nommé par la catégorie', () => {
    renderSheet();
    const radios = within(group('Catégorie')).getAllByRole('radio');
    expect(radios.map(r => r.getAttribute('value'))).toEqual(CATEGORIES.map(c => c.name));
    expect(within(group('Catégorie')).getByRole('radio', { name: 'Cuisine' })).not.toBeChecked();
  });

  it('chaque catégorie montre le nom de son type', () => {
    renderSheet();
    const label = within(group('Catégorie')).getByRole('radio', { name: 'Cuisine' }).closest('label') as HTMLElement;
    expect(label).toHaveTextContent('Feu');
    expect(label.getAttribute('data-type')).toBe('FIRE');
    expect(within(group('Catégorie')).getByRole('radio', { name: 'Cuisine' })).toHaveAccessibleDescription('Feu');
  });

  it('choisir « Cuisine » appelle onChange({ category: "Cuisine" })', () => {
    const { props } = renderSheet();
    fireEvent.click(within(group('Catégorie')).getByRole('radio', { name: 'Cuisine' }));
    expect(props.onChange).toHaveBeenCalledWith({ category: 'Cuisine' });
  });

  it('la catégorie choisie annonce son type (aria-live polite)', () => {
    const { container } = renderSheet({}, { category: 'Cuisine' });
    const live = container.querySelector('[aria-live="polite"][data-part="type-out"]') as HTMLElement;
    expect(live).not.toBeNull();
    expect(live).toHaveTextContent('Type');
    expect(live).toHaveTextContent('Feu');
    expect(within(group('Catégorie')).getByRole('radio', { name: 'Cuisine' })).toBeChecked();
  });

  it('sans catégorie : la région annoncée existe déjà, vide', () => {
    const { container } = renderSheet();
    const live = container.querySelector('[aria-live="polite"][data-part="type-out"]') as HTMLElement;
    expect(live).not.toBeNull();
    expect(live).toHaveTextContent('');
  });

  it('consignes ouvertes avec une catégorie : une seule rangée et « Changer » rouvre la liste', () => {
    renderSheet({ optionsOpen: true }, { category: 'Cuisine' });
    const radios = within(group('Catégorie')).getAllByRole('radio');
    expect(radios).toHaveLength(1);
    expect(radios[0]).toHaveAccessibleName('Cuisine');
    const change = screen.getByRole('button', { name: 'Changer' });
    fireEvent.click(change);
    expect(within(group('Catégorie')).getAllByRole('radio')).toHaveLength(CATEGORIES.length);
    expect(screen.queryByRole('button', { name: 'Changer' })).toBeNull();
    expect(within(group('Catégorie')).getByRole('radio', { name: 'Cuisine' })).toHaveFocus();
  });

  it('après « Changer », les flèches (choix sans pointeur) gardent la liste ouverte', () => {
    const { props, rerender } = renderSheet({ optionsOpen: true }, { category: 'Cuisine' });
    fireEvent.click(screen.getByRole('button', { name: 'Changer' }));
    // Une flèche native déplace et choisit : un change sans pointerdown.
    fireEvent.click(within(group('Catégorie')).getByRole('radio', { name: 'Sport' }));
    expect(props.onChange).toHaveBeenCalledWith({ category: 'Sport' });
    rerender(<EtabliSheet {...props} values={{ ...EMPTY, category: 'Sport' }} />);
    expect(within(group('Catégorie')).getAllByRole('radio')).toHaveLength(CATEGORIES.length);
    fireEvent.click(within(group('Catégorie')).getByRole('radio', { name: 'Voyage' }));
    rerender(<EtabliSheet {...props} values={{ ...EMPTY, category: 'Voyage' }} />);
    expect(within(group('Catégorie')).getAllByRole('radio')).toHaveLength(CATEGORIES.length);
  });

  it('après « Changer », le focus qui quitte le groupe replie la liste', () => {
    renderSheet({ optionsOpen: true }, { category: 'Cuisine' });
    fireEvent.click(screen.getByRole('button', { name: 'Changer' }));
    const cuisine = within(group('Catégorie')).getByRole('radio', { name: 'Cuisine' });
    const tech = within(group('Catégorie')).getByRole('radio', { name: 'Tech' });
    fireEvent.focusOut(cuisine, { relatedTarget: tech });
    expect(within(group('Catégorie')).getAllByRole('radio')).toHaveLength(CATEGORIES.length);
    const toggle = screen.getByRole('button', { name: /Consignes au graveur/ });
    fireEvent.focusOut(cuisine, { relatedTarget: toggle });
    expect(within(group('Catégorie')).getAllByRole('radio')).toHaveLength(1);
  });

  it('après « Changer », un choix au pointeur replie la liste', () => {
    renderSheet({ optionsOpen: true }, { category: 'Cuisine' });
    fireEvent.click(screen.getByRole('button', { name: 'Changer' }));
    const sport = within(group('Catégorie')).getByRole('radio', { name: 'Sport' });
    fireEvent.pointerDown(sport);
    fireEvent.click(sport);
    expect(within(group('Catégorie')).getAllByRole('radio')).toHaveLength(1);
  });

  it('après « Changer », un clic qui fait perdre le focus avant le choix (relatedTarget null) ne perd pas le choix', () => {
    const { props, rerender } = renderSheet({ optionsOpen: true }, { category: 'Cuisine' });
    fireEvent.click(screen.getByRole('button', { name: 'Changer' }));
    const cuisine = within(group('Catégorie')).getByRole('radio', { name: 'Cuisine' });
    const sport = within(group('Catégorie')).getByRole('radio', { name: 'Sport' });
    // Safari ne focalise pas un radio cliqué : le radio coché perd le focus vers rien, avant le clic.
    fireEvent.pointerDown(sport);
    fireEvent.focusOut(cuisine, { relatedTarget: null });
    expect(within(group('Catégorie')).getAllByRole('radio')).toHaveLength(CATEGORIES.length);
    fireEvent.click(sport);
    expect(props.onChange).toHaveBeenCalledWith({ category: 'Sport' });
    rerender(<EtabliSheet {...props} values={{ ...EMPTY, category: 'Sport' }} />);
    const radios = within(group('Catégorie')).getAllByRole('radio');
    expect(radios).toHaveLength(1);
    expect(radios[0]).toHaveAccessibleName('Sport');
  });

  it('consignes fermées : la liste entière, pas de « Changer »', () => {
    renderSheet({}, { category: 'Cuisine' });
    expect(within(group('Catégorie')).getAllByRole('radio')).toHaveLength(CATEGORIES.length);
    expect(screen.queryByRole('button', { name: 'Changer' })).toBeNull();
  });

  it('erreur de catégorie : message en role="alert", groupe décrit par lui', () => {
    renderSheet({ categoryError: 'Choisis une catégorie : elle donne son type à la carte.' });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Choisis une catégorie : elle donne son type à la carte.');
    expect(group('Catégorie').getAttribute('aria-describedby')).toContain(alert.id);
  });

  it('bouton « Consignes au graveur » : aria-expanded suit optionsOpen, et le clic bascule', () => {
    const { props, rerender } = renderSheet();
    const toggle = screen.getByRole('button', { name: /Consignes au graveur/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('Facultatif : rareté, durée, créature');
    fireEvent.click(toggle);
    expect(props.onToggleOptions).toHaveBeenCalledTimes(1);
    rerender(<EtabliSheet {...props} optionsOpen />);
    expect(screen.getByRole('button', { name: /Consignes au graveur/ })).toHaveAttribute('aria-expanded', 'true');
    const body = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    expect(body).not.toBeNull();
    expect(body).not.toHaveAttribute('hidden');
  });

  it('consignes fermées : les groupes facultatifs sont masqués', () => {
    renderSheet();
    expect(screen.queryByRole('group', { name: 'Rareté' })).toBeNull();
    expect(screen.queryByRole('slider')).toBeNull();
  });

  it('consignes repliées et renseignées : le résumé remplace le texte d’aide', () => {
    renderSheet({}, { rarity: 'LR', hoursRaw: '6', family: 'animal-fantastique', register: 'noble' });
    expect(screen.getByRole('button', { name: /Consignes au graveur/ })).toHaveTextContent('LR · 60 PV · Chimère · Impassible');
  });

  it('groupe « Rareté » : Libre, SR, SSR, UR, LR ; choisir LR appelle onChange', () => {
    const { props } = renderSheet({ optionsOpen: true });
    const radios = within(group('Rareté')).getAllByRole('radio');
    expect(radios.map(r => r.getAttribute('value'))).toEqual(['', 'SR', 'SSR', 'UR', 'LR']);
    for (const name of ['Libre', 'SR', 'SSR', 'UR', 'LR']) {
      expect(within(group('Rareté')).getByRole('radio', { name })).toBeInTheDocument();
    }
    expect(within(group('Rareté')).getByRole('radio', { name: 'Libre' })).toBeChecked();
    fireEvent.click(within(group('Rareté')).getByRole('radio', { name: 'LR' }));
    expect(props.onChange).toHaveBeenCalledWith({ rarity: 'LR' });
  });

  it('rareté forcée : l’intitulé dit « LR — Maîtrise rare » et le radio est coché', () => {
    renderSheet({ optionsOpen: true }, { rarity: 'LR' });
    expect(screen.getByText('LR — Maîtrise rare')).toBeInTheDocument();
    const lr = within(group('Rareté')).getByRole('radio', { name: 'LR' });
    expect(lr).toBeChecked();
    expect(lr).toHaveAccessibleDescription('Maîtrise rare');
  });

  it('groupes « Créature » (5) et « Registre » (4), noms complets en aria-label', () => {
    const { props } = renderSheet({ optionsOpen: true });
    const fams = within(group('Créature')).getAllByRole('radio');
    expect(fams).toHaveLength(5);
    expect(fams.map(r => r.getAttribute('value'))).toEqual(['', 'animal-reel', 'animal-fantastique', 'objet-mecanique', 'mineral-elemental']);
    expect(within(group('Créature')).getByRole('radio', { name: 'Chimère : Animal fantastique' })).toBeInTheDocument();
    expect(within(group('Créature')).getByRole('radio', { name: 'Libre' })).toBeChecked();
    const regs = within(group('Registre')).getAllByRole('radio');
    expect(regs).toHaveLength(4);
    expect(regs.map(r => r.getAttribute('value'))).toEqual(['', 'mignon', 'brut', 'noble']);
    fireEvent.click(within(group('Créature')).getByRole('radio', { name: 'Chimère : Animal fantastique' }));
    expect(props.onChange).toHaveBeenCalledWith({ family: 'animal-fantastique' });
    fireEvent.click(within(group('Registre')).getByRole('radio', { name: 'Impassible' }));
    expect(props.onChange).toHaveBeenCalledWith({ register: 'noble' });
  });

  it('Durée : la règle dit « libre, l’Atelier décide » puis « 6 heures, 60 PV »', () => {
    const { props, rerender } = renderSheet({ optionsOpen: true });
    const range = screen.getByRole('slider', { name: 'Durée' });
    expect(range).toHaveAttribute('aria-valuetext', 'libre, l’Atelier décide');
    expect(range).toHaveValue('0');
    expect(range).toHaveAttribute('min', '0');
    expect(range).toHaveAttribute('max', '40');
    fireEvent.change(range, { target: { value: '6' } });
    expect(props.onChange).toHaveBeenCalledWith({ hoursRaw: '6' });
    rerender(<EtabliSheet {...props} values={{ ...EMPTY, hoursRaw: '6' }} />);
    expect(screen.getByRole('slider', { name: 'Durée' })).toHaveAttribute('aria-valuetext', '6 heures, 60 PV');
    expect(screen.getByRole('slider', { name: 'Durée' })).toHaveValue('6');
    expect(screen.getByText('6 h = 60 PV')).toBeInTheDocument();
  });

  it('Durée ramenée à 0 : la durée redevient libre', () => {
    const { props } = renderSheet({ optionsOpen: true }, { hoursRaw: '6' });
    fireEvent.change(screen.getByRole('slider', { name: 'Durée' }), { target: { value: '0' } });
    expect(props.onChange).toHaveBeenCalledWith({ hoursRaw: '' });
  });

  it('« Durée exacte, en heures » : un vrai number de 0,5 à 200 au pas de 0,5', () => {
    const { props } = renderSheet({ optionsOpen: true }, { hoursRaw: '6.5' });
    const exact = screen.getByLabelText('Durée exacte, en heures');
    expect(exact).toHaveAttribute('type', 'number');
    expect(exact).toHaveAttribute('min', '0.5');
    expect(exact).toHaveAttribute('max', '200');
    expect(exact).toHaveAttribute('step', '0.5');
    expect(exact).toHaveValue(6.5);
    expect(screen.getByRole('slider', { name: 'Durée' })).toHaveAttribute('aria-valuetext', '6,5 heures, 65 PV');
    fireEvent.change(exact, { target: { value: '12' } });
    expect(props.onChange).toHaveBeenCalledWith({ hoursRaw: '12' });
  });

  it('au-delà de 40 h, la règle reste en butée', () => {
    renderSheet({ optionsOpen: true }, { hoursRaw: '120' });
    const range = screen.getByRole('slider', { name: 'Durée' });
    expect(range).toHaveValue('40');
    expect(range).toHaveAttribute('aria-valuetext', '120 heures, 1200 PV');
  });

  it('« Un mot au graveur » : 500 caractères, compteur « 0 / 500 » en description', () => {
    const { props, rerender } = renderSheet({ optionsOpen: true });
    const comment = screen.getByRole('textbox', { name: 'Un mot au graveur' });
    expect(comment).toHaveAttribute('maxlength', '500');
    expect(comment).toHaveAccessibleDescription('0 / 500');
    fireEvent.change(comment, { target: { value: 'outils' } });
    expect(props.onChange).toHaveBeenCalledWith({ comment: 'outils' });
    rerender(<EtabliSheet {...props} values={{ ...EMPTY, comment: 'outils' }} />);
    expect(screen.getByRole('textbox', { name: 'Un mot au graveur' })).toHaveAccessibleDescription('6 / 500');
  });

  it('ligne « requis » : le texte reçu, en alerte une fois levée', () => {
    const { rerender, props, container } = renderSheet({ need: 'Requis : le titre, la catégorie' });
    const need = screen.getByText('Requis : le titre, la catégorie');
    expect(need.closest('[data-part="need"]')).not.toHaveAttribute('data-alert');
    rerender(<EtabliSheet {...props} need="Il manque : la catégorie" needAlert />);
    expect(screen.getByText('Il manque : la catégorie').closest('[data-part="need"]')).toHaveAttribute('data-alert');
    rerender(<EtabliSheet {...props} need="" />);
    // La région annoncée reste montée, vide : sa prochaine mise à jour sera lue.
    const empty = container.querySelector('[data-part="need"]');
    expect(empty).not.toBeNull();
    expect(empty).toHaveAttribute('aria-live', 'polite');
    expect(empty).toHaveTextContent('');
    expect(screen.getByRole('button', { name: 'Graver la carte' })).not.toHaveAttribute('aria-describedby');
  });

  it('erreur de soumission en role="alert"', () => {
    renderSheet({ submitError: 'Impossible de contacter le serveur. Vérifie ta connexion.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Impossible de contacter le serveur. Vérifie ta connexion.');
  });

  it('« Graver la carte » est un bouton de soumission ; soumettre appelle onSubmit', () => {
    const { props } = renderSheet();
    const submit = screen.getByRole('button', { name: 'Graver la carte' });
    expect(submit).toHaveAttribute('type', 'submit');
    fireEvent.click(submit);
    expect(props.onSubmit).toHaveBeenCalledTimes(1);
  });

  it('occupé (busy) : la soumission ne relance rien', () => {
    const { props } = renderSheet({ busy: true });
    fireEvent.submit(screen.getByRole('form', { name: 'Bon de gravure' }));
    expect(props.onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Graver la carte' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('aucune catégorie active : le message et le lien vers /profil, le bouton reste', () => {
    renderSheet({ categories: [] });
    const message = screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Aucune catégorie active. Active-en une dans ton Profil.');
    expect(message).toBeInTheDocument();
    expect(within(message).getByRole('link')).toHaveAttribute('href', '/profil');
    expect(within(group('Catégorie')).queryAllByRole('radio')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Graver la carte' })).toBeInTheDocument();
  });

  it('14 catégories : 14 radios', () => {
    const many = Array.from({ length: 14 }, (_, i) => cat(`Catégorie ${i + 1}`, 'METAL'));
    renderSheet({ categories: many });
    expect(within(group('Catégorie')).getAllByRole('radio')).toHaveLength(14);
  });

  it('en-tête : « Titre : sur la plaque » puis « Titre gravé ✓ » ; le repère ramène au titre', () => {
    const onFocusTitle = vi.fn();
    const { rerender, props } = renderSheet({ onFocusTitle });
    const cue = screen.getByRole('button', { name: /Titre : sur la plaque/ });
    fireEvent.click(cue);
    expect(onFocusTitle).toHaveBeenCalledTimes(1);
    rerender(<EtabliSheet {...props} values={{ ...EMPTY, title: 'Monter' }} />);
    expect(screen.getByRole('button', { name: /Titre gravé ✓/ })).toBeInTheDocument();
  });

  it('consignes ouvertes : l’en-tête masqué ne laisse aucun repère focalisable', () => {
    const onFocusTitle = vi.fn();
    renderSheet({ onFocusTitle, optionsOpen: true });
    expect(screen.queryByRole('button', { name: /Titre/ })).toBeNull();
    expect(screen.getByRole('form', { name: 'Bon de gravure' })).toBeInTheDocument();
  });

  it('toute interaction dans le bon prévient le conteneur (vignette mobile)', () => {
    const onInteract = vi.fn();
    renderSheet({ onInteract });
    fireEvent.focusIn(within(group('Catégorie')).getByRole('radio', { name: 'Tech' }));
    expect(onInteract).toHaveBeenCalled();
  });
});
