// @vitest-environment jsdom
// components/card/PhotoViewer.test.tsx
// Visionneuse du journal (RG-23) : flèches, clavier, swipe, Escape, légende
// éditable, suppression confirmée.
// Les événements clavier partent de `document` : ils remontent à `window`, où le Dialog de
// confirmation écoute, et où la visionneuse (capture) les ignore pendant la confirmation.
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/journal-actions', () => ({ updatePhotoCaption: vi.fn(), deletePhoto: vi.fn() }));

import { PhotoViewer } from './PhotoViewer';
import { updatePhotoCaption, deletePhoto } from '@/lib/journal-actions';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { Dialog } from '@/components/ui/Dialog';
import type { JournalPhoto } from '@/types';

const PHOTOS: JournalPhoto[] = [
  { id: 'p1', card_id: 'c1', caption: 'Avant', width: 10, height: 10, created_at: '2026-10-01T10:00:00Z', url: 'https://s/p1' },
  { id: 'p2', card_id: 'c1', caption: null, width: 10, height: 10, created_at: '2026-10-13T10:00:00Z', url: 'https://s/p2' },
];

function renderViewer(over: Partial<React.ComponentProps<typeof PhotoViewer>> = {}) {
  const props = {
    cardId: 'c1',
    photos: PHOTOS,
    index: 0,
    canEdit: true,
    onIndexChange: vi.fn(),
    onClose: vi.fn(),
    onPhotoUpdated: vi.fn(),
    onPhotoDeleted: vi.fn(),
    ...over,
  };
  render(<ToastProvider><PhotoViewer {...props} /></ToastProvider>);
  return props;
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('PhotoViewer — navigation', () => {
  it('Tab reste dans la visionneuse (dernier → premier)', () => {
    renderViewer();
    const dialog = screen.getByRole('dialog');
    const focusables = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), textarea'));
    focusables[focusables.length - 1].focus();
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(document.activeElement).toBe(focusables[0]);
  });

  it('verrouille le défilement de la page et restaure la valeur d’origine', () => {
    document.body.style.overflow = 'scroll';
    const { unmount } = render(
      <ToastProvider>
        <PhotoViewer cardId="c1" photos={PHOTOS} index={0} canEdit onIndexChange={vi.fn()} onClose={vi.fn()} onPhotoUpdated={vi.fn()} onPhotoDeleted={vi.fn()} />
      </ToastProvider>
    );
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('scroll');
    document.body.style.overflow = '';
  });

  it('erreur de chargement de l’image → onImageError', () => {
    const onImageError = vi.fn();
    renderViewer({ onImageError });
    fireEvent.error(screen.getByTestId('photo-viewer-stage').querySelector('img')!);
    expect(onImageError).toHaveBeenCalledTimes(1);
  });

  it('dialogue plein écran, compteur, date d’ajout', () => {
    renderViewer();
    expect(screen.getByRole('dialog', { name: 'Photo 1 sur 2' })).toBeInTheDocument();
    expect(screen.getByText('Ajoutée le 1 octobre 2026')).toBeInTheDocument();
  });

  it('flèches et boutons, bornés aux extrémités', () => {
    const props = renderViewer();
    expect(screen.getByRole('button', { name: 'Photo précédente' })).toBeDisabled();
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(props.onIndexChange).toHaveBeenCalledWith(1);
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    expect(props.onIndexChange).toHaveBeenCalledTimes(1);
  });

  it('swipe gauche → photo suivante ; petit glissement ignoré', () => {
    const props = renderViewer();
    const stage = screen.getByTestId('photo-viewer-stage');
    fireEvent.pointerDown(stage, { clientX: 300 });
    fireEvent.pointerUp(stage, { clientX: 290 });
    expect(props.onIndexChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(stage, { clientX: 300 });
    fireEvent.pointerUp(stage, { clientX: 200 });
    expect(props.onIndexChange).toHaveBeenCalledWith(1);
  });

  it('Escape ferme', () => {
    const props = renderViewer();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalled();
  });

  it('Escape dans la légende modifiée ne ferme pas la visionneuse (brouillon gardé)', () => {
    const props = renderViewer();
    const caption = screen.getByLabelText('Légende');
    fireEvent.change(caption, { target: { value: 'Avant, retouchée' } });
    caption.focus();

    fireEvent.keyDown(caption, { key: 'Escape' });

    expect(props.onClose).not.toHaveBeenCalled();
    expect(caption).not.toHaveFocus();
    expect(caption).toHaveValue('Avant, retouchée');
  });

  it('Escape dans la légende inchangée ferme', () => {
    const props = renderViewer();
    const caption = screen.getByLabelText('Légende');
    caption.focus();

    fireEvent.keyDown(caption, { key: 'Escape' });

    expect(props.onClose).toHaveBeenCalled();
  });

  it('Escape hors légende ferme même avec un brouillon non enregistré', () => {
    const props = renderViewer();
    fireEvent.change(screen.getByLabelText('Légende'), { target: { value: 'Brouillon' } });

    fireEvent.keyDown(screen.getByRole('button', { name: 'Fermer la visionneuse' }), { key: 'Escape' });

    expect(props.onClose).toHaveBeenCalled();
  });

  it('les flèches tapées dans la légende ne changent pas de photo', () => {
    const props = renderViewer();
    fireEvent.keyDown(screen.getByLabelText('Légende'), { key: 'ArrowRight' });
    expect(props.onIndexChange).not.toHaveBeenCalled();
  });
});

describe('PhotoViewer — légende', () => {
  it('enregistre la légende et remonte la photo mise à jour', async () => {
    (updatePhotoCaption as Mock).mockResolvedValue({});
    const props = renderViewer();

    fireEvent.change(screen.getByLabelText('Légende'), { target: { value: ' Après ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(props.onPhotoUpdated).toHaveBeenCalledWith({ ...PHOTOS[0], caption: 'Après' }));
    expect(updatePhotoCaption).toHaveBeenCalledWith('p1', 'c1', ' Après ');
  });

  it('erreur serveur affichée, photo inchangée', async () => {
    (updatePhotoCaption as Mock).mockResolvedValue({ error: 'Cette carte est en Réserve : son journal est gelé.' });
    const props = renderViewer();

    fireEvent.change(screen.getByLabelText('Légende'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('journal est gelé');
    expect(props.onPhotoUpdated).not.toHaveBeenCalled();
  });

  it('champ limité à 280 caractères', () => {
    renderViewer();
    expect(screen.getByLabelText('Légende')).toHaveAttribute('maxLength', '280');
  });

  it('lecture seule → légende affichée sans champ ni 🗑', () => {
    renderViewer({ canEdit: false });
    expect(screen.getByText('Avant')).toBeInTheDocument();
    expect(screen.queryByLabelText('Légende')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Supprimer la photo' })).not.toBeInTheDocument();
  });
});

describe('PhotoViewer — suppression', () => {
  it('confirmation avec les textes de la fiche, puis suppression', async () => {
    (deletePhoto as Mock).mockResolvedValue({});
    const props = renderViewer();

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la photo' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Supprimer la photo ?');
    expect(dialog).toHaveTextContent('Elle sera définitivement effacée.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }));

    await waitFor(() => expect(props.onPhotoDeleted).toHaveBeenCalledWith('p1'));
    expect(deletePhoto).toHaveBeenCalledWith('p1', 'c1');
  });

  it('Escape pendant la confirmation ferme la confirmation, pas la visionneuse', () => {
    const props = renderViewer();
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la photo' }));

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(props.onClose).not.toHaveBeenCalled();
  });
});

describe('PhotoViewer dans un Dialog parent (inspecteur, #187)', () => {
  function Harness({ onParentClose }: { onParentClose: () => void }) {
    const [viewing, setViewing] = useState(true);
    return (
      <ToastProvider>
        <Dialog open onClose={onParentClose} label="Parent">
          <button type="button">Dans le parent</button>
          {viewing && (
            <PhotoViewer
              cardId="c1"
              photos={PHOTOS}
              index={0}
              canEdit
              onIndexChange={vi.fn()}
              onClose={() => setViewing(false)}
              onPhotoUpdated={vi.fn()}
              onPhotoDeleted={vi.fn()}
            />
          )}
        </Dialog>
      </ToastProvider>
    );
  }

  it('Escape ferme seulement la visionneuse, le Dialog parent reste ouvert', () => {
    const onParentClose = vi.fn();
    render(<Harness onParentClose={onParentClose} />);
    expect(screen.getByRole('dialog', { name: /^Photo 1 sur 2/ })).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('button', { name: 'Fermer la visionneuse' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /^Photo/ })).not.toBeInTheDocument();
    expect(onParentClose).not.toHaveBeenCalled();

    // Un second Escape ferme alors le parent.
    fireEvent.keyDown(screen.getByRole('button', { name: 'Dans le parent' }), { key: 'Escape' });
    expect(onParentClose).toHaveBeenCalledTimes(1);
  });

  it('Escape dans une légende modifiée ne ferme ni la visionneuse ni le parent', () => {
    const onParentClose = vi.fn();
    render(<Harness onParentClose={onParentClose} />);
    const caption = screen.getByRole('textbox', { name: 'Légende' });
    fireEvent.change(caption, { target: { value: 'Autre légende' } });
    fireEvent.keyDown(caption, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: /^Photo 1 sur 2/ })).toBeInTheDocument();
    expect(onParentClose).not.toHaveBeenCalled();
  });

  it('démonter le Dialog parent visionneuse ouverte restaure body.style.overflow', () => {
    document.body.style.overflow = 'scroll';
    const { unmount } = render(<Harness onParentClose={vi.fn()} />);
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('scroll');
  });
});

describe('PhotoViewer — fiche de conservation (#195)', () => {
  it('voile opaque, date et légende sous la photo, flèches hors de la photo', () => {
    renderViewer();
    const dialog = screen.getByRole('dialog', { name: 'Photo 1 sur 2' });
    expect(dialog.className).toMatch(/\bbg-scrim\b/);
    expect(dialog.className).not.toMatch(/bg-scrim\/\d+/);
    const figure = dialog.querySelector('figure')!;
    expect(within(figure).getByText('Ajoutée le 1 octobre 2026')).toBeInTheDocument();
    expect(within(figure).getByText('Avant')).toBeInTheDocument();
    expect(figure).not.toContainElement(screen.getByRole('button', { name: 'Photo suivante' }));
    expect(figure).not.toContainElement(screen.getByRole('button', { name: 'Photo précédente' }));
    expect(screen.getByRole('button', { name: 'Photo précédente' }).className).not.toMatch(/opacity/);
  });

  it('flèches écrites en clair : Précédente / Suivante', () => {
    renderViewer();
    expect(screen.getByRole('button', { name: 'Photo précédente' })).toHaveTextContent('Précédente');
    expect(screen.getByRole('button', { name: 'Photo suivante' })).toHaveTextContent('Suivante');
  });

  it('barre haute : compteur, Supprimer la photo et Fermer la visionneuse avant la photo', () => {
    renderViewer();
    const dialog = screen.getByRole('dialog', { name: 'Photo 1 sur 2' });
    const figure = dialog.querySelector('figure')!;
    const del = screen.getByRole('button', { name: 'Supprimer la photo' });
    const close = screen.getByRole('button', { name: 'Fermer la visionneuse' });
    expect(del.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(close.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(dialog).getByText('1 / 2')).toBeInTheDocument();
  });
});
