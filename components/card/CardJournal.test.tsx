// @vitest-environment jsdom
// components/card/CardJournal.test.tsx
// Onglet Journal (RG-23, issue #161) : trois états, ajout multiple, quota,
// format illisible, échec + Réessayer.
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/journal-actions', () => ({
  listCardPhotos: vi.fn(),
  preparePhotoUpload: vi.fn(),
  addPhoto: vi.fn(),
  updatePhotoCaption: vi.fn(),
  deletePhoto: vi.fn(),
}));
vi.mock('@/lib/journal-upload', () => ({ uploadPhoto: vi.fn() }));
vi.mock('@/lib/photo-compress', () => ({ compressPhoto: vi.fn() }));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));

import { CardJournal } from './CardJournal';
import { listCardPhotos, deletePhoto } from '@/lib/journal-actions';
import { uploadPhoto } from '@/lib/journal-upload';
import { ToastProvider } from '@/components/ui/ToastProvider';
import type { JournalPhoto } from '@/types';

function photo(i: number): JournalPhoto {
  return { id: `p${i}`, card_id: 'c1', caption: null, width: 10, height: 10, created_at: `2026-10-0${i}T00:00:00Z`, url: `https://s/p${i}` };
}

function files(n: number): File[] {
  return Array.from({ length: n }, (_, i) => new File([new Uint8Array([i])], `f${i}.jpg`, { type: 'image/jpeg' }));
}

function renderJournal(props: Partial<{ canEdit: boolean; onCountChange: (n: number) => void }> = {}) {
  return render(
    <ToastProvider>
      <CardJournal cardId="c1" canEdit={props.canEdit ?? true} onCountChange={props.onCountChange} />
    </ToastProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

describe('CardJournal — états', () => {
  it('loading puis vide : texte de la fiche + bouton d’ajout', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    renderJournal();

    // La zone de toasts porte aussi un role=status (#187) : on cible celui du journal.
    expect(screen.getByText('Chargement du journal…').closest('[role="status"]')).not.toBeNull();
    expect(await screen.findByText("Aucune photo. Garde une trace de l'avancement.")).toBeInTheDocument();
    expect(screen.getByLabelText('Ajouter des photos')).toHaveAttribute('accept', 'image/*');
    expect(screen.getByLabelText('Ajouter des photos')).toHaveAttribute('multiple');
    expect(screen.getByLabelText('Ajouter des photos')).not.toHaveAttribute('capture');
  });

  it('le libellé du champ sr-only porte l’anneau de focus clavier', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    renderJournal();

    const label = (await screen.findByLabelText('Ajouter des photos')).closest('label');
    expect(label).not.toBeNull();
    expect(label).toHaveClass('has-[:focus-visible]:ring-2', 'has-[:focus-visible]:ring-primary', 'has-[:focus-visible]:ring-offset-2');
  });

  it('erreur → alerte + Réessayer qui recharge', async () => {
    (listCardPhotos as Mock)
      .mockResolvedValueOnce({ error: 'Erreur base de données' })
      .mockResolvedValueOnce({ photos: [photo(1)] });
    renderJournal();

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('button', { name: 'Ouvrir la photo 1' })).toBeInTheDocument();
  });

  it('Server Action rejetée → message réseau, jamais un journal vide', async () => {
    (listCardPhotos as Mock).mockRejectedValue(new Error('fetch failed'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderJournal();

    expect(await screen.findByRole('alert')).toHaveTextContent('Journal indisponible — réessaie.');
    expect(screen.queryByText("Aucune photo. Garde une trace de l'avancement.")).not.toBeInTheDocument();
  });

  it('grille chronologique + compte remonté au parent', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1), photo(2)] });
    const onCountChange = vi.fn();
    renderJournal({ onCountChange });

    const buttons = await screen.findAllByRole('button', { name: /Ouvrir la photo/ });
    expect(buttons.map(b => b.getAttribute('aria-label'))).toEqual(['Ouvrir la photo 1', 'Ouvrir la photo 2']);
    await waitFor(() => expect(onCountChange).toHaveBeenLastCalledWith(2));
  });

  it('lecture seule (canEdit=false) → pas de bouton d’ajout', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    renderJournal({ canEdit: false });

    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");
    expect(screen.queryByLabelText('Ajouter des photos')).not.toBeInTheDocument();
  });
});

describe('CardJournal — ajout', () => {
  it('quota : 10 en place, 5 choisies → 2 envoyées, toast « 12 photos max — 3 ignorées »', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: Array.from({ length: 10 }, (_, i) => photo(i + 1)) });
    (uploadPhoto as Mock).mockResolvedValue({ status: 'done' });
    renderJournal();
    await screen.findByRole('button', { name: 'Ouvrir la photo 10' });

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(5) } });

    expect(await screen.findByText('12 photos max — 3 ignorées')).toBeInTheDocument();
    await waitFor(() => expect(uploadPhoto).toHaveBeenCalledTimes(2));
  });

  it('format illisible retiré + toast ; la photo valide part et la grille se recharge', async () => {
    (listCardPhotos as Mock)
      .mockResolvedValueOnce({ photos: [] })
      .mockResolvedValueOnce({ photos: [photo(1)] });
    (uploadPhoto as Mock)
      .mockResolvedValueOnce({ status: 'unsupported' })
      .mockResolvedValueOnce({ status: 'done' });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(2) } });

    expect(await screen.findByText('Format non pris en charge — utilise JPEG, PNG ou WebP.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Ouvrir la photo 1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument();
    expect(listCardPhotos).toHaveBeenCalledTimes(2);
  });

  it('échec → vignette en erreur avec Réessayer, toast « 1 photo(s) non envoyée(s). »', async () => {
    (listCardPhotos as Mock).mockResolvedValueOnce({ photos: [] }).mockResolvedValue({ photos: [photo(1)] });
    (uploadPhoto as Mock)
      .mockResolvedValueOnce({ status: 'failed', error: 'network' })
      .mockResolvedValueOnce({ status: 'done' });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(1) } });

    expect(await screen.findByText('1 photo(s) non envoyée(s).')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer l’envoi' }));
    expect(await screen.findByRole('button', { name: 'Ouvrir la photo 1' })).toBeInTheDocument();
    expect(uploadPhoto).toHaveBeenCalledTimes(2);
  });

  it('lot mixte : format illisible + échec → un seul toast avec les deux messages', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    (uploadPhoto as Mock)
      .mockResolvedValueOnce({ status: 'unsupported' })
      .mockResolvedValueOnce({ status: 'failed', error: 'network' });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(2) } });

    const toast = await screen.findByText(/Format non pris en charge/);
    expect(toast).toHaveTextContent('Format non pris en charge — utilise JPEG, PNG ou WebP. 1 photo(s) non envoyée(s).');
  });

  it('rechargement échoué après envoi → alerte inline, Réessayer recharge et retire « Envoyée »', async () => {
    (listCardPhotos as Mock)
      .mockResolvedValueOnce({ photos: [] })
      .mockResolvedValueOnce({ error: 'Erreur base de données' })
      .mockResolvedValueOnce({ photos: [photo(1)] });
    (uploadPhoto as Mock).mockResolvedValue({ status: 'done' });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(1) } });

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
    expect(screen.getByText('Envoyée')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));

    expect(await screen.findByRole('button', { name: 'Ouvrir la photo 1' })).toBeInTheDocument();
    expect(screen.queryByText('Envoyée')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('pendant un envoi, la vignette affiche l’étape et l’ajout est désactivé', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    let finish: (v: { status: 'done' }) => void = () => {};
    (uploadPhoto as Mock).mockImplementation((_c: string, _f: File, _d: unknown, onStep: (s: string) => void) => {
      onStep('uploading');
      return new Promise(resolve => { finish = resolve; });
    });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(1) } });

    expect(await screen.findByText('Envoi…')).toBeInTheDocument();
    expect(screen.getByLabelText('Ajouter des photos')).toBeDisabled();
    finish({ status: 'done' });
  });

  it('un clic sur une vignette ouvre la visionneuse ; supprimer la dernière photo la ferme', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1)] });
    (deletePhoto as Mock).mockResolvedValue({});
    const onCountChange = vi.fn();
    renderJournal({ onCountChange });

    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir la photo 1' }));
    expect(screen.getByRole('dialog', { name: 'Photo 1 sur 1' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la photo' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(onCountChange).toHaveBeenLastCalledWith(0));
  });

  it('refus définitif : vignette « Refusée » sans Réessayer, raison dans le toast, ✕ la retire', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    (uploadPhoto as Mock).mockResolvedValueOnce({ status: 'rejected', error: '12 photos max atteint.' });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(1) } });

    expect(await screen.findByText('12 photos max atteint.')).toBeInTheDocument();
    expect(screen.getByText('Refusée')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Réessayer l’envoi' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retirer la photo' }));
    expect(screen.queryByText('Refusée')).not.toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });

  it('échec passager : Réessayer et Retirer ; retirer libère la place du quota', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: Array.from({ length: 11 }, (_, i) => photo(i + 1)) });
    (uploadPhoto as Mock).mockResolvedValueOnce({ status: 'failed', error: 'network' });
    renderJournal();
    await screen.findByRole('button', { name: 'Ouvrir la photo 11' });

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(1) } });
    await screen.findByText('1 photo(s) non envoyée(s).');
    expect(screen.getByLabelText('Ajouter des photos')).toBeDisabled(); // 11 + 1 vignette = 12

    expect(screen.getByRole('button', { name: 'Réessayer l’envoi' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retirer la photo' }));

    expect(screen.queryByText('Échec')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Ajouter des photos')).toBeEnabled();
  });

  it('retirer une vignette en échec pendant que le lot continue : la suivante s’envoie quand même', async () => {
    (listCardPhotos as Mock).mockResolvedValueOnce({ photos: [] }).mockResolvedValue({ photos: [photo(1)] });
    let finishSecond: (v: { status: 'done' }) => void = () => {};
    (uploadPhoto as Mock)
      .mockResolvedValueOnce({ status: 'failed', error: 'network' })
      .mockImplementationOnce(() => new Promise(resolve => { finishSecond = resolve; }));
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(2) } });
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer la photo' }));
    finishSecond({ status: 'done' });

    expect(await screen.findByRole('button', { name: 'Ouvrir la photo 1' })).toBeInTheDocument();
    expect(screen.queryByText('Échec')).not.toBeInTheDocument();
  });

  it('toast de fin de lot : format, raisons de refus distinctes puis échecs, dans cet ordre', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    (uploadPhoto as Mock)
      .mockResolvedValueOnce({ status: 'unsupported' })
      .mockResolvedValueOnce({ status: 'rejected', error: 'Cette carte est en Réserve : son journal est gelé.' })
      .mockResolvedValueOnce({ status: 'rejected', error: 'Cette carte est en Réserve : son journal est gelé.' })
      .mockResolvedValueOnce({ status: 'failed', error: 'network' });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");

    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(4) } });

    expect(
      await screen.findByText(
        'Format non pris en charge — utilise JPEG, PNG ou WebP. Cette carte est en Réserve : son journal est gelé. 1 photo(s) non envoyée(s).'
      )
    ).toBeInTheDocument();
  });
});

describe('CardJournal — URL signées périmées', () => {
  it('rechargement après lot échoué, puis erreur d’image après 55 min → le rechargement réussi retire « Envoyée »', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    (listCardPhotos as Mock)
      .mockResolvedValueOnce({ photos: [photo(1)] })
      .mockResolvedValueOnce({ error: 'Erreur base de données' })
      .mockResolvedValueOnce({ photos: [photo(1), photo(2)] });
    (uploadPhoto as Mock).mockResolvedValue({ status: 'done' });
    renderJournal();
    const img = (await screen.findByRole('button', { name: 'Ouvrir la photo 1' })).querySelector('img')!;
    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(1) } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
    expect(screen.getByText('Envoyée')).toBeInTheDocument();

    now.mockReturnValue(1_000_000 + 55 * 60_000);
    fireEvent.error(img);

    expect(await screen.findByRole('button', { name: 'Ouvrir la photo 2' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Envoyée')).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  afterEach(() => vi.restoreAllMocks());

  it('image en erreur après 55 min → un seul rechargement, même pour deux erreurs simultanées', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1), photo(2)] });
    renderJournal();
    const [img1, img2] = (await screen.findAllByRole('button', { name: /Ouvrir la photo/ })).map(b => b.querySelector('img')!);

    now.mockReturnValue(1_000_000 + 55 * 60_000);
    fireEvent.error(img1);
    fireEvent.error(img2);

    await waitFor(() => expect(listCardPhotos).toHaveBeenCalledTimes(2));
    await new Promise(r => setTimeout(r, 0));
    expect(listCardPhotos).toHaveBeenCalledTimes(2);
  });

  it('image en erreur avec des URL fraîches → aucun rechargement (pas de boucle)', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1)] });
    renderJournal();
    const img = (await screen.findByRole('button', { name: 'Ouvrir la photo 1' })).querySelector('img')!;

    fireEvent.error(img);

    await new Promise(r => setTimeout(r, 0));
    expect(listCardPhotos).toHaveBeenCalledTimes(1);
  });
});

describe('CardJournal — focus (#177)', () => {
  it('#177 : fermer la visionneuse rend le focus à la vignette ouverte', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1), photo(2)] });
    renderJournal();
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir la photo 2' }));

    fireEvent.click(screen.getByRole('button', { name: 'Fermer la visionneuse' }));

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Ouvrir la photo 2' }));
  });

  it('#177 : seule photo supprimée → le focus va sur « Ajouter des photos »', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1)] });
    (deletePhoto as Mock).mockResolvedValue({});
    renderJournal();
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir la photo 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la photo' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Ajouter des photos')));
  });

  it('#177 : retirer l’unique vignette en échec → le focus va sur « Ajouter des photos »', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    (uploadPhoto as Mock).mockResolvedValueOnce({ status: 'failed', error: 'network' });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");
    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(1) } });

    fireEvent.click(await screen.findByRole('button', { name: 'Retirer la photo' }));

    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Ajouter des photos')));
  });

  it('#177 : retirer une vignette en échec → le focus va sur le contrôle de la vignette voisine', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [] });
    (uploadPhoto as Mock).mockResolvedValue({ status: 'failed', error: 'network' });
    renderJournal();
    await screen.findByText("Aucune photo. Garde une trace de l'avancement.");
    fireEvent.change(screen.getByLabelText('Ajouter des photos'), { target: { files: files(2) } });
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Retirer la photo' })).toHaveLength(2));

    fireEvent.click(screen.getAllByRole('button', { name: 'Retirer la photo' })[0]);

    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Réessayer l’envoi' })));
  });
});

describe('CardJournal — fiche de conservation (#195)', () => {
  it('« Ajouter des photos » est secondaire, vignettes datées', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1)] });
    renderJournal();
    const label = (await screen.findByLabelText('Ajouter des photos')).closest('label')!;
    expect(label.className).not.toMatch(/\bbg-primary\b/);
    expect(await screen.findByText('1 octobre 2026')).toBeInTheDocument();
  });

  it('en-tête « Journal · n photo(s) »', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1), photo(2)] });
    renderJournal();
    expect(await screen.findByText('Journal · 2 photos')).toBeInTheDocument();
  });

  it('ajout indisponible (quota) : jamais l’opacité seule', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: Array.from({ length: 12 }, (_, i) => photo((i % 9) + 1)).map((p, i) => ({ ...p, id: `p${i}` })) });
    renderJournal();
    const input = await screen.findByLabelText('Ajouter des photos');
    expect(input).toBeDisabled();
    expect(input.closest('label')!.className).not.toMatch(/opacity/);
  });
});

describe('CardJournal — visionneuse signalée à la fiche (#195)', () => {
  it('onViewerOpenChange suit l’ouverture et la fermeture de la visionneuse', async () => {
    (listCardPhotos as Mock).mockResolvedValue({ photos: [photo(1)] });
    const onViewerOpenChange = vi.fn();
    render(
      <ToastProvider>
        <CardJournal cardId="c1" canEdit onViewerOpenChange={onViewerOpenChange} />
      </ToastProvider>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir la photo 1' }));
    expect(onViewerOpenChange).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer la visionneuse' }));
    expect(onViewerOpenChange).toHaveBeenLastCalledWith(false);
  });
});
