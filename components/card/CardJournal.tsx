// components/card/CardJournal.tsx
// Onglet Journal de l'inspecteur (RG-23, issue #161) : grille chronologique
// de 3 colonnes, ajout multiple (compression → URL signée → Storage → ligne),
// une vignette d'étape par envoi, envois séquentiels. Chargé à l'ouverture de
// l'onglet (URL signées d'une heure, jamais mises en cache par le SW).
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { listCardPhotos, preparePhotoUpload, addPhoto } from '@/lib/journal-actions';
import { uploadPhoto, type UploadDeps, type UploadStep } from '@/lib/journal-upload';
import { compressPhoto } from '@/lib/photo-compress';
import { createClient } from '@/lib/supabase/client';
import {
  JOURNAL_BUCKET, JOURNAL_MESSAGES, MAX_PHOTOS, failedUploadsMessage, formatDay, quotaIgnoredMessage, signedUrlsMayHaveExpired, splitSelection,
} from '@/lib/journal';
import { useToast } from '@/components/ui/ToastProvider';
import { Button, buttonClasses } from '@/components/ui/Button';
import { PhotoViewer } from './PhotoViewer';
import type { JournalPhoto } from '@/types';

const UPLOAD_DEPS: UploadDeps = {
  compress: compressPhoto,
  prepare: preparePhotoUpload,
  add: addPhoto,
  upload: async (path, token, blob) => {
    const { error } = await createClient()
      .storage.from(JOURNAL_BUCKET)
      .uploadToSignedUrl(path, token, blob, { contentType: blob.type });
    if (error) {
      console.error('[CardJournal] storage upload', error);
      return { error: error.message };
    }
    return {};
  },
};

const STEP_LABELS: Record<UploadStep, string> = {
  compressing: 'Compression…',
  uploading: 'Envoi…',
  saving: 'Enregistrement…',
};

type PhotosResult = { photos: JournalPhoto[] } | { error: string };

// Ne lève jamais : une Server Action rejetée devient un message réseau, jamais un journal vide.
async function fetchPhotos(cardId: string): Promise<PhotosResult> {
  try {
    return await listCardPhotos(cardId);
  } catch (error) {
    console.error('[CardJournal] listCardPhotos failed', error);
    return { error: JOURNAL_MESSAGES.network };
  }
}

type Tile = {
  key: number;
  file: File;
  previewUrl: string;
  state: UploadStep | 'error' | 'rejected' | 'done';
  /** Raison d'un refus définitif (affichée en title et dans le toast du lot). */
  reason?: string;
};

interface CardJournalProps {
  cardId: string;
  /** HAND ou ARCHIVED (RG-23) ; jamais vrai pour une carte en Réserve. */
  canEdit: boolean;
  onCountChange?: (count: number) => void;
  /** Visionneuse ouverte ou fermée (#195) : la fiche met sa lumière en pause dessous. */
  onViewerOpenChange?: (open: boolean) => void;
}

export function CardJournal({ cardId, canEdit, onCountChange, onViewerOpenChange }: CardJournalProps) {
  const { showToast } = useToast();
  const [photos, setPhotos] = useState<JournalPhoto[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [busy, setBusy] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  // Miroir synchrone de « tiles » : les mises à jour passent par commitTiles, jamais par un updater (qui doit rester pur).
  const tilesRef = useRef<Tile[]>([]);
  const nextKey = useRef(0);
  const lastItemRef = useRef<HTMLLIElement>(null);
  const scrolledRef = useRef(false);
  const loadedAtRef = useRef(0);
  const refreshingRef = useRef(false);
  const thumbRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const addInputRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLUListElement>(null);
  // Clés des vignettes candidates au focus après un retrait (suivantes puis précédentes) ; null = rien à faire.
  const focusAfterRemoveRef = useRef<number[] | null>(null);
  // Dernière photo vue ; -1 = plus de vignette. null = rien à restaurer.
  const lastViewedRef = useRef<number | null>(null);

  // Applique un résultat de chargement ; false si le journal reste indisponible.
  const applyResult = useCallback((result: PhotosResult): boolean => {
    if ('error' in result) {
      setLoadError(result.error);
      return false;
    }
    setLoadError(null);
    loadedAtRef.current = Date.now();
    setPhotos(result.photos);
    return true;
  }, []);

  const load = useCallback(async (): Promise<boolean> => applyResult(await fetchPhotos(cardId)), [cardId, applyResult]);

  // Chargement initial : le fetch est découplé du setState (appliqué dans le .then).
  useEffect(() => {
    let cancelled = false;
    void fetchPhotos(cardId).then(result => {
      if (!cancelled) applyResult(result);
    });
    return () => {
      cancelled = true;
    };
  }, [cardId, applyResult]);

  useEffect(() => {
    if (photos) onCountChange?.(photos.length);
  }, [photos, onCountChange]);

  // À l'ouverture, la grille défile jusqu'à la dernière photo (fiche, parcours 2).
  useEffect(() => {
    if (!photos?.length || scrolledRef.current) return;
    scrolledRef.current = true;
    lastItemRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [photos]);

  // À la fermeture de la visionneuse, le focus revient sur la vignette de la dernière photo vue,
  // à défaut sur la dernière vignette, à défaut sur « Ajouter des photos » (#177).
  useEffect(() => {
    if (viewerIndex !== null || lastViewedRef.current === null || !photos) return;
    const target =
      thumbRefs.current[Math.min(lastViewedRef.current, photos.length - 1)] ?? addInputRef.current;
    lastViewedRef.current = null;
    target?.focus();
  }, [viewerIndex, photos]);

  // Après un retrait, le bouton cliqué disparaît : le focus passe au premier contrôle de la vignette voisine
  // (suivante d'abord), à défaut à « Ajouter des photos » (#177).
  useEffect(() => {
    const candidates = focusAfterRemoveRef.current;
    if (candidates === null) return;
    focusAfterRemoveRef.current = null;
    for (const key of candidates) {
      const control = gridRef.current?.querySelector<HTMLButtonElement>(`li[data-tile-key="${key}"] button`);
      if (control) {
        control.focus();
        return;
      }
    }
    addInputRef.current?.focus();
  }, [tiles]);

  // Libère les aperçus restants au démontage.
  useEffect(() => {
    return () => {
      for (const t of tilesRef.current) URL.revokeObjectURL(t.previewUrl);
    };
  }, []);

  function commitTiles(next: Tile[]) {
    tilesRef.current = next;
    setTiles(next);
  }

  function setTileState(key: number, state: Tile['state'], reason?: string) {
    commitTiles(tilesRef.current.map(t => (t.key === key ? { ...t, state, reason } : t)));
  }

  function dropTiles(predicate: (t: Tile) => boolean) {
    const dropped = tilesRef.current.filter(predicate);
    if (dropped.length === 0) return;
    for (const t of dropped) URL.revokeObjectURL(t.previewUrl);
    commitTiles(tilesRef.current.filter(t => !predicate(t)));
  }

  // Les photos envoyées remplacent leur vignette locale une fois signées ; si le rechargement échoue, la vignette reste.
  async function reloadAndDropDone() {
    if (await load()) dropTiles(t => t.state === 'done');
  }

  async function runUploads(batch: Tile[]) {
    setBusy(true);
    let failed = 0;
    let unsupported = 0;
    let rejected = 0;
    // Raisons distinctes, pour le toast ; `rejected` compte les vignettes.
    const refusals: string[] = [];
    for (const tile of batch) {
      const outcome = await uploadPhoto(cardId, tile.file, UPLOAD_DEPS, step => setTileState(tile.key, step));
      if (outcome.status === 'done') setTileState(tile.key, 'done');
      else if (outcome.status === 'unsupported') {
        unsupported++;
        dropTiles(t => t.key === tile.key);
      } else if (outcome.status === 'rejected') {
        rejected++;
        if (!refusals.includes(outcome.error)) refusals.push(outcome.error);
        setTileState(tile.key, 'rejected', outcome.error);
      } else {
        failed++;
        setTileState(tile.key, 'error');
      }
    }
    // Un seul toast à la fois (ToastProvider) : format, refus définitifs, puis échecs passagers.
    const messages: string[] = [];
    if (unsupported > 0) messages.push(JOURNAL_MESSAGES.unsupportedFormat);
    messages.push(...refusals);
    if (failed > 0) messages.push(failedUploadsMessage(failed));
    if (messages.length > 0) showToast(messages.join(' '));
    if (batch.length - unsupported - rejected - failed > 0) await reloadAndDropDone();
    setBusy(false);
  }

  function handleFiles(list: FileList | null, input: HTMLInputElement) {
    const selected = Array.from(list ?? []);
    input.value = ''; // permet de re-sélectionner le même fichier
    if (selected.length === 0) return;
    const { accepted, ignored } = splitSelection(selected.length, (photos?.length ?? 0) + tiles.length);
    if (ignored > 0) showToast(quotaIgnoredMessage(ignored));
    const batch: Tile[] = selected.slice(0, accepted).map(file => ({
      key: nextKey.current++,
      file,
      previewUrl: URL.createObjectURL(file),
      state: 'compressing',
    }));
    if (batch.length === 0) return;
    commitTiles([...tilesRef.current, ...batch]);
    void runUploads(batch);
  }

  function handleRetry(tile: Tile) {
    setTileState(tile.key, 'compressing');
    void runUploads([{ ...tile, state: 'compressing' }]);
  }

  // URL signées d'une heure : une image en erreur recharge la liste, mais seulement si les URL ont pu expirer.
  // Une image réellement cassée avec une URL fraîche ne relance rien : pas de boucle.
  async function handleImageError() {
    if (refreshingRef.current || !signedUrlsMayHaveExpired(loadedAtRef.current, Date.now())) return;
    refreshingRef.current = true;
    try {
      await reloadAndDropDone();
    } finally {
      refreshingRef.current = false;
    }
  }

  function handleRemove(tile: Tile) {
    const index = tilesRef.current.findIndex(t => t.key === tile.key);
    const others = tilesRef.current.filter(t => t.key !== tile.key).map(t => t.key);
    focusAfterRemoveRef.current = [...others.slice(index), ...others.slice(0, index).reverse()];
    dropTiles(t => t.key === tile.key);
  }

  // #195 : la visionneuse réellement affichée (une liste rechargée plus courte la démonte aussi).
  const viewerShown = viewerIndex !== null && photos !== null && photos[viewerIndex] !== undefined;
  useEffect(() => {
    onViewerOpenChange?.(viewerShown);
  }, [viewerShown, onViewerOpenChange]);

  if (photos === null && loadError === null) {
    return <p role="status" className="text-sm text-muted">Chargement du journal…</p>;
  }

  if (photos === null) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">{loadError}</p>
        <Button variant="secondary" onClick={() => void load()}>
          Réessayer
        </Button>
      </div>
    );
  }

  const full = photos.length + tiles.length >= MAX_PHOTOS;
  const empty = photos.length === 0 && tiles.length === 0;

  return (
    <div className="flex flex-col gap-3">
      {/* Fiche de conservation (#195) : l'ajout est une action SECONDAIRE de la fiche. */}
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="font-body text-sm font-bold tracking-normal text-muted">
          Journal · {photos.length} {photos.length > 1 ? 'photos' : 'photo'}
        </h2>
      {canEdit && (
        <label
          className={buttonClasses({
            variant: 'secondary',
            className: [
              // L'input est sr-only : l'anneau de focus clavier se dessine sur le libellé.
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-void',
              // Indisponible (envoi en cours, quota) : filet en tirets et texte atténué, jamais l'opacité seule.
              busy || full ? 'cursor-not-allowed border-dashed text-muted!' : 'cursor-pointer',
            ].join(' '),
          })}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
          Ajouter des photos
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={busy || full}
            aria-label="Ajouter des photos"
            ref={addInputRef}
            className="sr-only"
            onChange={e => handleFiles(e.currentTarget.files, e.currentTarget)}
          />
        </label>
      )}
      </div>

      {loadError !== null && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">{loadError}</p>
          <Button variant="secondary" onClick={() => void reloadAndDropDone()}>
            Réessayer
          </Button>
        </div>
      )}

      {empty ? (
        <p className="text-sm text-muted">{JOURNAL_MESSAGES.empty}</p>
      ) : (
        <ul ref={gridRef} role="list" aria-label="Photos du journal" className="grid grid-cols-3 gap-2.5 md:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.id} ref={i === photos.length - 1 ? lastItemRef : undefined}>
              {/* Tirage : marge de papier, filet et ombre de matière, date d'ajout dessous. */}
              <button
                type="button"
                ref={el => { thumbRefs.current[i] = el; }}
                aria-label={`Ouvrir la photo ${i + 1}`}
                onClick={() => { lastViewedRef.current = i; setViewerIndex(i); }}
                className="block w-full bg-surface p-1.5 pb-2 text-left shadow-[0_0_0_1px_var(--color-mat-rule),0_6px_10px_-8px_var(--color-mat-shadow-deep)]"
              >
                <img src={p.url} alt={p.caption ?? ''} loading="lazy" onError={() => void handleImageError()} className="aspect-square w-full object-cover" />
                <span className="mt-1 block text-xs italic leading-snug text-muted">{formatDay(p.created_at)}</span>
              </button>
            </li>
          ))}
          {tiles.map(tile => (
            <li key={`tile-${tile.key}`} data-tile-key={tile.key} className="relative overflow-hidden bg-surface p-1.5 shadow-[0_0_0_1px_var(--color-mat-rule)]">
              <img src={tile.previewUrl} alt="" className="aspect-square w-full object-cover opacity-60" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-scrim/40 p-1 text-center text-xs font-medium text-on-scrim">
                {tile.state === 'error' || tile.state === 'rejected' ? (
                  <>
                    <span title={tile.reason}>{tile.state === 'rejected' ? 'Refusée' : 'Échec'}</span>
                    <div className="flex gap-1">
                      {tile.state === 'error' && (
                        <button
                          type="button"
                          aria-label="Réessayer l’envoi"
                          disabled={busy}
                          onClick={() => handleRetry(tile)}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-md bg-on-scrim/90 text-scrim disabled:opacity-50"
                        >
                          ↻
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label="Retirer la photo"
                        onClick={() => handleRemove(tile)}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-md bg-on-scrim/90 text-scrim"
                      >
                        ✕
                      </button>
                    </div>
                  </>
                ) : tile.state === 'done' ? (
                  <span>Envoyée</span>
                ) : (
                  <span role="status">{STEP_LABELS[tile.state]}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {viewerIndex !== null && photos[viewerIndex] && (
        <PhotoViewer
          cardId={cardId}
          photos={photos}
          index={viewerIndex}
          canEdit={canEdit}
          onIndexChange={i => { lastViewedRef.current = i; setViewerIndex(i); }}
          onClose={() => setViewerIndex(null)}
          onImageError={() => void handleImageError()}
          onPhotoUpdated={updated => setPhotos(current => current?.map(p => (p.id === updated.id ? updated : p)) ?? current)}
          onPhotoDeleted={photoId => {
            const remaining = photos.filter(p => p.id !== photoId);
            lastViewedRef.current = remaining.length === 0 ? -1 : Math.min(viewerIndex, remaining.length - 1);
            setPhotos(remaining);
            setViewerIndex(remaining.length === 0 ? null : Math.min(viewerIndex, remaining.length - 1));
          }}
        />
      )}
    </div>
  );
}
