// components/card/PhotoViewer.tsx
// Visionneuse plein écran du journal (RG-23) : swipe (pointer events) et
// flèches entre les photos, Escape pour fermer (sauf depuis une légende modifiée
// non enregistrée), date d'ajout, légende éditable, suppression avec confirmation. Pendant la
// confirmation, le clavier appartient à ConfirmDialog (Escape ne ferme que la confirmation).
// Fiche de conservation (#195) : voile OPAQUE, photo pleine largeur, légende et date dessous
// (<figure>), flèches « Précédente » / « Suivante » sous la légende, jamais sur la photo.
'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { updatePhotoCaption, deletePhoto } from '@/lib/journal-actions';
import { CAPTION_MAX, formatAddedOn, normalizeCaption } from '@/lib/journal';
import { FOCUSABLE_SELECTOR } from '@/components/ui/focus-trap';
import { lockScroll, unlockScroll } from '@/components/ui/dialog-stack';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import type { JournalPhoto } from '@/types';
import styles from './PhotoViewer.module.css';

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

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} sur ${photos.length}`}
      className="fixed inset-0 z-[var(--z-viewer)] flex flex-col overflow-y-auto bg-scrim text-on-scrim"
    >
      {/* Barre haute : compteur, suppression (si modifiable), fermeture. */}
      <div className="flex min-h-14 items-center gap-2 py-1.5 pl-4 pr-2">
        <span className="min-w-0 flex-1 font-display text-sm tracking-[0.08em]">{index + 1} / {photos.length}</span>
        {canEdit && (
          <button
            type="button"
            aria-label="Supprimer la photo"
            disabled={pending}
            onClick={() => setConfirming(true)}
            className={`${styles.btn} ${styles.icon}`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
            </svg>
          </button>
        )}
        <button ref={closeRef} type="button" aria-label="Fermer la visionneuse" onClick={onClose} className={`${styles.btn} ${styles.icon}`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      {/* La photo prend toute la largeur ; légende et date juste dessous ; les flèches restent
          sous la légende, à portée du pouce, jamais sur la photo. */}
      <div
        data-testid="photo-viewer-stage"
        className="flex min-h-0 flex-1 touch-pan-y select-none flex-col justify-center md:items-center md:px-6"
        onPointerDown={e => { pointerStart.current = e.clientX; }}
        onPointerUp={e => handlePointerUp(e.clientX)}
        onPointerCancel={() => { pointerStart.current = null; }}
      >
        <figure className="m-0 flex min-h-0 flex-col md:w-full md:max-w-[1000px]">
          <img
            src={photo.url}
            alt={photo.caption ?? ''}
            draggable={false}
            onError={onImageError}
            className="h-auto max-h-[calc(100dvh-300px)] w-full object-contain md:max-h-[calc(100dvh-260px)]"
          />
          <figcaption className="px-4 pt-3.5">
            {photo.caption && <p className="text-base">{photo.caption}</p>}
            <span className={`text-sm ${styles.date}`}>{formatAddedOn(photo.created_at)}</span>
          </figcaption>
        </figure>
      </div>

      <div className="flex justify-between gap-2 px-4 pb-2 pt-3.5 md:mx-auto md:w-full md:max-w-[1000px]">
        <button type="button" aria-label="Photo précédente" disabled={!hasPrev} onClick={() => onIndexChange(index - 1)} className={styles.btn}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
          Précédente
        </button>
        <button type="button" aria-label="Photo suivante" disabled={!hasNext} onClick={() => onIndexChange(index + 1)} className={styles.btn}>
          Suivante
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
      </div>

      <div className="flex flex-col gap-2 px-4 pb-4 pt-2 md:mx-auto md:w-full md:max-w-[1000px]">
        {canEdit && (
          <form onSubmit={handleSave} className="flex flex-col gap-2">
            <label htmlFor="photo-caption" className={`text-xs ${styles.date}`}>Légende</label>
            <textarea
              id="photo-caption"
              value={draft}
              maxLength={CAPTION_MAX}
              rows={2}
              onChange={e => setDraft(e.target.value)}
              className="rounded-md bg-on-scrim/10 px-3 py-2 text-base text-on-scrim placeholder:text-on-scrim/50 md:text-sm"
            />
            <div className="flex items-center justify-between gap-2">
              <span className={`font-mono text-xs ${styles.date}`}>{draft.length}/{CAPTION_MAX}</span>
              <Button type="submit" disabled={pending || unchanged}>
                Enregistrer
              </Button>
            </div>
          </form>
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
