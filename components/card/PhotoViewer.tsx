// components/card/PhotoViewer.tsx
// Visionneuse plein écran du journal (RG-23) : swipe (pointer events) et
// flèches entre les photos, Escape pour fermer (sauf depuis une légende modifiée
// non enregistrée), date d'ajout, légende éditable, 🗑 avec confirmation. Pendant la confirmation, le clavier
// appartient à ConfirmDialog (Escape ne ferme que la confirmation).
'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { updatePhotoCaption, deletePhoto } from '@/lib/journal-actions';
import { CAPTION_MAX, formatAddedOn, normalizeCaption } from '@/lib/journal';
import { FOCUSABLE_SELECTOR } from '@/components/ui/focus-trap';
import { lockScroll, unlockScroll } from '@/components/ui/dialog-stack';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/ToastProvider';
import type { JournalPhoto } from '@/types';

const SWIPE_PX = 50;

/** Piège de Tab de la visionneuse : cycle explicite, toujours consommé (preventDefault). */
function cycleTab(e: KeyboardEvent, container: HTMLElement): void {
  const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  e.preventDefault();
  if (focusables.length === 0) return;
  const active = document.activeElement;
  const current = active instanceof HTMLElement ? focusables.indexOf(active) : -1;
  const step = e.shiftKey ? -1 : 1;
  const next =
    current === -1
      ? (e.shiftKey ? focusables.length - 1 : 0)
      : (current + step + focusables.length) % focusables.length;
  focusables[next].focus();
}

interface PhotoViewerProps {
  cardId: string;
  photos: JournalPhoto[];
  index: number;
  canEdit: boolean;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  onPhotoUpdated: (photo: JournalPhoto) => void;
  onPhotoDeleted: (photoId: string) => void;
  onImageError?: () => void;
}

export function PhotoViewer({
  cardId, photos, index, canEdit, onIndexChange, onClose, onPhotoUpdated, onPhotoDeleted, onImageError,
}: PhotoViewerProps) {
  const photo = photos[index];
  const { showToast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState(photo.caption ?? '');
  const [trackedId, setTrackedId] = useState(photo.id);
  const [pending, startTransition] = useTransition();
  const pointerStart = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Changement de photo : la légende en cours d'édition repart de la nouvelle.
  if (photo.id !== trackedId) {
    setTrackedId(photo.id);
    setDraft(photo.caption ?? '');
    setError(null);
  }

  const hasPrev = index > 0;
  const hasNext = index < photos.length - 1;
  const unchanged = draft.trim() === (photo.caption ?? '');

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  // aria-modal : la page derrière ne défile pas tant que la visionneuse est ouverte.
  // Verrou à compteur partagé avec les Dialog : un démontage simultané (inspecteur
  // fermé visionneuse ouverte) ne laisse jamais `overflow: hidden`.
  useEffect(() => {
    lockScroll();
    return unlockScroll;
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (confirming) return;
      if (e.key === 'Tab') {
        // Tab traité ici et consommé (preventDefault), sinon le piège du Dialog
        // parent (inspecteur, écouteur en bouillonnement) reprendrait la main.
        if (dialogRef.current) cycleTab(e, dialogRef.current);
        return;
      }
      if (e.key === 'Escape') {
        // Légende modifiée et non enregistrée : Escape quitte seulement le champ,
        // la visionneuse (et le brouillon) reste ouverte.
        // Dans les deux cas la touche est consommée : le Dialog parent (inspecteur)
        // ignore un Échap dont `defaultPrevented` est vrai (#187).
        e.preventDefault();
        if (e.target instanceof HTMLTextAreaElement && !unchanged) {
          e.target.blur();
          return;
        }
        onClose();
        return;
      }
      // La cible peut être document/window (pas un Element) : pas de closest().
      if (e.target instanceof Element && e.target.closest('input, textarea')) return;
      if (e.key === 'ArrowLeft' && hasPrev) onIndexChange(index - 1);
      if (e.key === 'ArrowRight' && hasNext) onIndexChange(index + 1);
    }
    // Phase de capture : s'exécute avant l'écouteur `window` (bouillonnement) du Dialog de la
    // confirmation, tant que `confirming` est encore vrai. En bouillonnement, un vrai navigateur
    // peut vider les microtâches entre les deux écouteurs : React re-rendrait avec confirming=false
    // et Escape fermerait aussi la visionneuse.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [confirming, hasPrev, hasNext, unchanged, index, onClose, onIndexChange]);

  function handlePointerUp(clientX: number) {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (start === null) return;
    const dx = clientX - start;
    if (dx <= -SWIPE_PX && hasNext) onIndexChange(index + 1);
    else if (dx >= SWIPE_PX && hasPrev) onIndexChange(index - 1);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const result = await updatePhotoCaption(photo.id, cardId, draft);
        if (result.error) {
          setError(result.error);
          return;
        }
        const normalized = normalizeCaption(draft);
        onPhotoUpdated({ ...photo, caption: 'caption' in normalized ? normalized.caption : photo.caption });
        showToast('Légende enregistrée');
      } catch (err) {
        console.error('[PhotoViewer] updatePhotoCaption failed', err);
        setError('Légende non enregistrée — réessaie.');
      }
    });
  }

  function handleDelete() {
    setConfirming(false);
    setError(null);
    startTransition(async () => {
      try {
        const result = await deletePhoto(photo.id, cardId);
        if (result.error) {
          setError(result.error);
          return;
        }
        onPhotoDeleted(photo.id);
        showToast('Photo supprimée');
      } catch (err) {
        console.error('[PhotoViewer] deletePhoto failed', err);
        setError('Photo non supprimée — réessaie.');
      }
    });
  }

  const navButton =
    'flex min-h-11 min-w-11 items-center justify-center rounded-full bg-on-scrim/10 text-xl text-on-scrim motion-safe:transition-colors hover:bg-on-scrim/20 disabled:opacity-30';

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} sur ${photos.length}`}
      className="fixed inset-0 z-[var(--z-viewer)] flex flex-col bg-scrim/95 text-on-scrim"
    >
      <div className="flex items-center justify-between px-4 py-2">
        <span className="font-mono text-xs">{index + 1} / {photos.length}</span>
        <button ref={closeRef} type="button" aria-label="Fermer la visionneuse" onClick={onClose} className={navButton}>
          ×
        </button>
      </div>

      <div
        data-testid="photo-viewer-stage"
        className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center px-2 select-none"
        onPointerDown={e => { pointerStart.current = e.clientX; }}
        onPointerUp={e => handlePointerUp(e.clientX)}
        onPointerCancel={() => { pointerStart.current = null; }}
      >
        <img src={photo.url} alt={photo.caption ?? ''} draggable={false} onError={onImageError} className="max-h-full max-w-full object-contain" />
        <button
          type="button"
          aria-label="Photo précédente"
          disabled={!hasPrev}
          onClick={() => onIndexChange(index - 1)}
          className={`absolute left-2 top-1/2 -translate-y-1/2 ${navButton}`}
        >
          ‹
        </button>
        <button
          type="button"
          aria-label="Photo suivante"
          disabled={!hasNext}
          onClick={() => onIndexChange(index + 1)}
          className={`absolute right-2 top-1/2 -translate-y-1/2 ${navButton}`}
        >
          ›
        </button>
      </div>

      <div className="flex flex-col gap-2 px-4 pb-4 pt-2">
        <p className="text-xs text-on-scrim/70">{formatAddedOn(photo.created_at)}</p>
        {canEdit ? (
          <form onSubmit={handleSave} className="flex flex-col gap-2">
            <label htmlFor="photo-caption" className="text-xs text-on-scrim/70">Légende</label>
            <textarea
              id="photo-caption"
              value={draft}
              maxLength={CAPTION_MAX}
              rows={2}
              onChange={e => setDraft(e.target.value)}
              className="rounded-md bg-on-scrim/10 px-3 py-2 text-base text-on-scrim placeholder:text-on-scrim/50 md:text-sm"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-on-scrim/60">{draft.length}/{CAPTION_MAX}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-label="Supprimer la photo"
                  disabled={pending}
                  onClick={() => setConfirming(true)}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-md bg-on-scrim/10 motion-safe:transition-colors hover:bg-danger disabled:opacity-50"
                >
                  🗑
                </button>
                <button
                  type="submit"
                  disabled={pending || unchanged}
                  className="flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-50"
                >
                  Enregistrer
                </button>
              </div>
            </div>
          </form>
        ) : (
          photo.caption && <p className="text-sm">{photo.caption}</p>
        )}
        {error && (
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">{error}</p>
        )}
      </div>

      {confirming && (
        <ConfirmDialog
          open
          title="Supprimer la photo ?"
          description="Elle sera définitivement effacée."
          confirmLabel="Supprimer"
          onConfirm={handleDelete}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
