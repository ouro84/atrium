// lib/journal-upload.test.ts
// Orchestration d'un envoi de photo (RG-23) : compression → URL signée →
// envoi Storage → ligne en base. Dépendances injectées.
import { describe, it, expect, vi } from 'vitest';
import { uploadPhoto, type UploadDeps } from './journal-upload';
import { UnsupportedImageError, JOURNAL_MESSAGES } from './journal';

const FILE = new File([new Uint8Array([1])], 'photo.jpg', { type: 'image/jpeg' });
const COMPRESSED = { blob: new Blob([new Uint8Array([2])], { type: 'image/webp' }), format: 'webp' as const, width: 1600, height: 1200 };

function deps(overrides: Partial<UploadDeps> = {}): UploadDeps {
  return {
    compress: vi.fn(async () => COMPRESSED),
    prepare: vi.fn(async () => ({ photoId: 'p1', path: 'u/c/p1.webp', token: 'tok' })),
    upload: vi.fn(async () => ({})),
    add: vi.fn(async () => ({})),
    ...overrides,
  };
}

describe('uploadPhoto', () => {
  it('chemin nominal : étapes dans l’ordre, ligne ajoutée avec format et dimensions compressées', async () => {
    const d = deps();
    const steps: string[] = [];

    const outcome = await uploadPhoto('c', FILE, d, s => steps.push(s));

    expect(outcome).toEqual({ status: 'done' });
    expect(steps).toEqual(['compressing', 'uploading', 'saving']);
    expect(d.prepare).toHaveBeenCalledWith('c', 'webp');
    expect(d.upload).toHaveBeenCalledWith('u/c/p1.webp', 'tok', COMPRESSED.blob);
    expect(d.add).toHaveBeenCalledWith('c', 'p1', 'webp', 1600, 1200);
  });

  it('image indécodable → « unsupported », rien n’est envoyé', async () => {
    const d = deps({ compress: vi.fn(async () => { throw new UnsupportedImageError('x.heic'); }) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'unsupported' });
    expect(d.prepare).not.toHaveBeenCalled();
  });

  it('autre échec de compression → « failed »', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const d = deps({ compress: vi.fn(async () => { throw new Error('canvas'); }) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'failed', error: 'compression' });
    errorSpy.mockRestore();
  });

  it('refus définitif à la préparation (quota) → « rejected » avec la raison', async () => {
    const d = deps({ prepare: vi.fn(async () => ({ error: JOURNAL_MESSAGES.quota })) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'rejected', error: JOURNAL_MESSAGES.quota });
    expect(d.upload).not.toHaveBeenCalled();
  });

  it('refus définitif à l’ajout (carte passée en Réserve) → « rejected »', async () => {
    const d = deps({ add: vi.fn(async () => ({ error: JOURNAL_MESSAGES.frozen })) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'rejected', error: JOURNAL_MESSAGES.frozen });
  });

  it('erreur passagère à la préparation (base) → « failed » avec le message', async () => {
    const d = deps({ prepare: vi.fn(async () => ({ error: JOURNAL_MESSAGES.db })) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'failed', error: JOURNAL_MESSAGES.db });
    expect(d.upload).not.toHaveBeenCalled();
  });

  it('échec de l’envoi Storage → « failed », aucune ligne', async () => {
    const d = deps({ upload: vi.fn(async () => ({ error: 'network' })) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'failed', error: 'network' });
    expect(d.add).not.toHaveBeenCalled();
  });

  it('échec de l’insert → « failed »', async () => {
    const d = deps({ add: vi.fn(async () => ({ error: 'Erreur base de données' })) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'failed', error: 'Erreur base de données' });
  });

  it('Server Action rejetée (réseau, timeout) → « failed », jamais une exception', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const d = deps({ prepare: vi.fn(async () => { throw new Error('fetch failed'); }) });

    expect(await uploadPhoto('c', FILE, d)).toEqual({ status: 'failed', error: 'network' });
    errorSpy.mockRestore();
  });
});
