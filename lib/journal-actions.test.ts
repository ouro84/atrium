// lib/journal-actions.test.ts
// Server Actions du journal photo (RG-23, issue #161). La requête de garde
// (statut de la carte) est la première réponse de la file du mock.
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import {
  listCardPhotos, preparePhotoUpload, addPhoto, updatePhotoCaption, deletePhoto,
} from './journal-actions';
import { JOURNAL_MESSAGES } from './journal';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

const USER = { id: 'user-1' };
const CARD = '99999999-8888-4777-8666-555555555555';
const PHOTO = '11111111-2222-4333-8444-555555555555';

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('surface', () => {
  it("n'exporte que les 5 Server Actions du journal (aucun helper)", async () => {
    const mod = await import('./journal-actions');
    expect(Object.keys(mod).sort()).toEqual([
      'addPhoto', 'deletePhoto', 'listCardPhotos', 'preparePhotoUpload', 'updatePhotoCaption',
    ]);
  });
});

describe('listCardPhotos', () => {
  it('ordre chronologique, URL signées 1 h, objet manquant écarté', async () => {
    const rows = [
      { id: 'p1', card_id: CARD, storage_path: `user-1/${CARD}/p1.webp`, caption: null, width: 10, height: 10, created_at: '2026-10-01T00:00:00Z' },
      { id: 'p2', card_id: CARD, storage_path: `user-1/${CARD}/p2.webp`, caption: 'Mur', width: 10, height: 10, created_at: '2026-10-02T00:00:00Z' },
    ];
    const client = makeSupabase({
      user: USER,
      responses: [{ data: rows, error: null }],
      storage: {
        createSignedUrls: [{
          data: [
            { path: `user-1/${CARD}/p1.webp`, signedUrl: 'https://s/p1', error: null },
            { path: `user-1/${CARD}/p2.webp`, signedUrl: '', error: 'Object not found' },
          ],
          error: null,
        }],
      },
    });
    useSupabase(client);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await listCardPhotos(CARD);

    expect(res).toEqual({
      photos: [{ id: 'p1', card_id: CARD, caption: null, width: 10, height: 10, created_at: '2026-10-01T00:00:00Z', url: 'https://s/p1' }],
    });
    expect(client._builder.order).toHaveBeenCalledWith('created_at', { ascending: true });
    expect(client.storage.from).toHaveBeenCalledWith('card-journal');
    expect(client._bucket.createSignedUrls).toHaveBeenCalledWith([`user-1/${CARD}/p1.webp`, `user-1/${CARD}/p2.webp`], 3600);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('journal vide → aucune signature demandée', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: [], error: null }] });
    useSupabase(client);

    expect(await listCardPhotos(CARD)).toEqual({ photos: [] });
    expect(client._bucket.createSignedUrls).not.toHaveBeenCalled();
  });

  it('erreur DB → message, jamais une liste vide', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: null, error: { message: 'boom' } }] });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await listCardPhotos(CARD)).toEqual({ error: JOURNAL_MESSAGES.db });
  });

  it('sans session → « Non authentifié »', async () => {
    useSupabase(makeSupabase({ user: null }));
    expect(await listCardPhotos(CARD)).toEqual({ error: 'Non authentifié' });
  });
});

describe('preparePhotoUpload', () => {
  it('carte HAND sous le quota → URL d’envoi signée sur {user}/{card}/{id}.webp', async () => {
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(PHOTO);
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'HAND' }, error: null }, { count: 3, error: null }],
      storage: { createSignedUploadUrl: [{ data: { signedUrl: 'https://s/u', token: 'tok', path: 'x' }, error: null }] },
    });
    useSupabase(client);

    const res = await preparePhotoUpload(CARD, 'webp');

    expect(res).toEqual({ photoId: PHOTO, path: `user-1/${CARD}/${PHOTO}.webp`, token: 'tok' });
    expect(client._bucket.createSignedUploadUrl).toHaveBeenCalledWith(`user-1/${CARD}/${PHOTO}.webp`);
  });

  it('carte ARCHIVED → autorisé (exception RG-06)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'ARCHIVED' }, error: null }, { count: 0, error: null }],
    });
    useSupabase(client);

    expect('token' in (await preparePhotoUpload(CARD, 'jpeg'))).toBe(true);
  });

  it('carte DECK → refus « journal gelé » (RG-03), aucune URL', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: { status: 'DECK' }, error: null }] });
    useSupabase(client);

    expect(await preparePhotoUpload(CARD, 'webp')).toEqual({ error: JOURNAL_MESSAGES.frozen });
    expect(client._bucket.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it('carte introuvable (autre utilisateur, RLS) → « Carte introuvable. »', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: null }] }));
    expect(await preparePhotoUpload(CARD, 'webp')).toEqual({ error: JOURNAL_MESSAGES.notFound });
  });

  it('12 photos déjà → quota, aucune URL', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'HAND' }, error: null }, { count: 12, error: null }],
    });
    useSupabase(client);

    expect(await preparePhotoUpload(CARD, 'webp')).toEqual({ error: JOURNAL_MESSAGES.quota });
    expect(client._bucket.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it('format inconnu → refus avant toute requête', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);

    expect(await preparePhotoUpload(CARD, 'gif' as never)).toEqual({ error: JOURNAL_MESSAGES.invalid });
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe('addPhoto', () => {
  it('insère la ligne sur le chemin recalculé côté serveur, réveille la carte, revalide', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { status: 'HAND' }, error: null }, // garde
        { error: null }, // insert
        { error: null }, // touchCardActivity
      ],
    });
    useSupabase(client);

    expect(await addPhoto(CARD, PHOTO, 'webp', 1600, 1200)).toEqual({});
    expect(client._builder.insert).toHaveBeenCalledWith({
      id: PHOTO,
      card_id: CARD,
      user_id: 'user-1',
      storage_path: `user-1/${CARD}/${PHOTO}.webp`,
      width: 1600,
      height: 1200,
    });
    expect(client._builder.update).toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
    expect(revalidatePath).toHaveBeenCalledWith('/pantheon');
  });

  it('quota dépassé par le trigger → objet envoyé supprimé, message quota', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { status: 'HAND' }, error: null },
        { error: { message: 'card_photos_quota_exceeded' } },
        { data: null, error: null }, // aucune ligne pour cet id : l'objet est orphelin
      ],
    });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await addPhoto(CARD, PHOTO, 'webp', 10, 10)).toEqual({ error: JOURNAL_MESSAGES.quota });
    expect(client._bucket.remove).toHaveBeenCalledWith([`user-1/${CARD}/${PHOTO}.webp`]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('autre erreur d’insert → objet supprimé, erreur DB', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { status: 'ARCHIVED' }, error: null },
        { error: { message: 'x' } },
        { data: null, error: null },
      ],
    });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await addPhoto(CARD, PHOTO, 'jpeg', 10, 10)).toEqual({ error: JOURNAL_MESSAGES.db });
    expect(client._bucket.remove).toHaveBeenCalledWith([`user-1/${CARD}/${PHOTO}.jpg`]);
  });

  it('carte passée en Réserve entre-temps → refus, objet supprimé', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'DECK' }, error: null }, { data: null, error: null }],
    });
    useSupabase(client);

    expect(await addPhoto(CARD, PHOTO, 'webp', 10, 10)).toEqual({ error: JOURNAL_MESSAGES.frozen });
    expect(client._bucket.remove).toHaveBeenCalledWith([`user-1/${CARD}/${PHOTO}.webp`]);
    expect(client._builder.insert).not.toHaveBeenCalled();
  });

  it('carte en Réserve mais photo déjà enregistrée sous cet id → objet conservé', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'DECK' }, error: null }, { data: { id: PHOTO }, error: null }],
    });
    useSupabase(client);

    expect(await addPhoto(CARD, PHOTO, 'webp', 10, 10)).toEqual({ error: JOURNAL_MESSAGES.frozen });
    expect(client._bucket.remove).not.toHaveBeenCalled();
  });

  it('double envoi : conflit de clé primaire sur une photo vivante → objet conservé', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { status: 'HAND' }, error: null },
        { error: { message: 'duplicate key value violates unique constraint "card_photos_pkey"' } },
        { data: { id: PHOTO }, error: null }, // la ligne existe : l'objet est celui d'une photo vivante
      ],
    });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await addPhoto(CARD, PHOTO, 'webp', 10, 10)).toEqual({ error: JOURNAL_MESSAGES.db });
    expect(client._bucket.remove).not.toHaveBeenCalled();
  });

  it("lecture d'existence en échec → objet conservé (dans le doute, on ne supprime pas)", async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'DECK' }, error: null }, { data: null, error: { message: 'boom' } }],
    });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await addPhoto(CARD, PHOTO, 'webp', 10, 10)).toEqual({ error: JOURNAL_MESSAGES.frozen });
    expect(client._bucket.remove).not.toHaveBeenCalled();
  });

  it('id non UUID ou dimensions hors bornes → refus sans requête', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);

    expect(await addPhoto(CARD, '../autre/x', 'webp', 10, 10)).toEqual({ error: JOURNAL_MESSAGES.invalid });
    expect(await addPhoto(CARD, PHOTO, 'webp', 0, 10)).toEqual({ error: JOURNAL_MESSAGES.invalid });
    expect(await addPhoto(CARD, PHOTO, 'webp', 1601, 10)).toEqual({ error: JOURNAL_MESSAGES.invalid });
    expect(await addPhoto('../autre', PHOTO, 'webp', 10, 10)).toEqual({ error: JOURNAL_MESSAGES.invalid });
    expect(client.from).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });
});

describe('updatePhotoCaption', () => {
  it('légende rognée enregistrée, pas de revalidation', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'ARCHIVED' }, error: null }, { error: null, count: 1 }],
    });
    useSupabase(client);

    expect(await updatePhotoCaption(PHOTO, CARD, '  Mur porteur ')).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ caption: 'Mur porteur' }, { count: 'exact' });
    expect(client._builder.eq).toHaveBeenCalledWith('card_id', CARD);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('légende vide → null', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'HAND' }, error: null }, { error: null, count: 1 }],
    });
    useSupabase(client);

    await updatePhotoCaption(PHOTO, CARD, '   ');
    expect(client._builder.update).toHaveBeenCalledWith({ caption: null }, { count: 'exact' });
  });

  it('281 caractères → refus sans requête', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);

    expect(await updatePhotoCaption(PHOTO, CARD, 'a'.repeat(281))).toEqual({ error: JOURNAL_MESSAGES.captionTooLong });
    expect(client.from).not.toHaveBeenCalled();
  });

  it('photo d’une autre carte (count 0) → « Photo introuvable. »', async () => {
    useSupabase(makeSupabase({
      user: USER,
      responses: [{ data: { status: 'HAND' }, error: null }, { error: null, count: 0 }],
    }));
    expect(await updatePhotoCaption(PHOTO, CARD, 'x')).toEqual({ error: JOURNAL_MESSAGES.photoNotFound });
  });

  it('carte DECK → journal gelé', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { status: 'DECK' }, error: null }] }));
    expect(await updatePhotoCaption(PHOTO, CARD, 'x')).toEqual({ error: JOURNAL_MESSAGES.frozen });
  });
});

describe('deletePhoto', () => {
  it('ligne supprimée puis objet, revalide', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { status: 'HAND' }, error: null }, // garde
        { data: { storage_path: `user-1/${CARD}/p1.webp` }, error: null }, // lecture de la photo
        { error: null, count: 1 }, // delete
      ],
    });
    useSupabase(client);

    expect(await deletePhoto(PHOTO, CARD)).toEqual({});
    expect(client._builder.delete).toHaveBeenCalledWith({ count: 'exact' });
    expect(client._bucket.remove).toHaveBeenCalledWith([`user-1/${CARD}/p1.webp`]);
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('échec Storage après suppression de la ligne → succès, erreur loggée', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { status: 'ARCHIVED' }, error: null },
        { data: { storage_path: `user-1/${CARD}/p1.webp` }, error: null },
        { error: null, count: 1 },
      ],
      storage: { remove: [{ data: null, error: { message: 'storage down' } }] },
    });
    useSupabase(client);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await deletePhoto(PHOTO, CARD)).toEqual({});
    expect(errorSpy).toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('suppression de la ligne en échec → erreur DB, objet conservé', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { status: 'HAND' }, error: null },
        { data: { storage_path: `user-1/${CARD}/p1.webp` }, error: null },
        { error: { message: 'boom' } },
      ],
    });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await deletePhoto(PHOTO, CARD)).toEqual({ error: JOURNAL_MESSAGES.db });
    expect(client._bucket.remove).not.toHaveBeenCalled();
  });

  it('photo absente de cette carte → « Photo introuvable. »', async () => {
    useSupabase(makeSupabase({
      user: USER,
      responses: [{ data: { status: 'HAND' }, error: null }, { data: null, error: null }],
    }));
    expect(await deletePhoto(PHOTO, CARD)).toEqual({ error: JOURNAL_MESSAGES.photoNotFound });
  });

  it('carte DECK → journal gelé, rien supprimé', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: { status: 'DECK' }, error: null }] });
    useSupabase(client);

    expect(await deletePhoto(PHOTO, CARD)).toEqual({ error: JOURNAL_MESSAGES.frozen });
    expect(client._bucket.remove).not.toHaveBeenCalled();
  });
});

describe('identifiants non UUID', () => {
  it('chaque action refuse un id invalide sans aucune requête', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    const invalid = { error: JOURNAL_MESSAGES.invalid };

    expect(await listCardPhotos('card-1')).toEqual(invalid);
    expect(await preparePhotoUpload('a/b', 'webp')).toEqual(invalid);
    expect(await addPhoto('a/b', PHOTO, 'webp', 10, 10)).toEqual(invalid);
    expect(await updatePhotoCaption(PHOTO, 'card-1', 'x')).toEqual(invalid);
    expect(await updatePhotoCaption('p1', CARD, 'x')).toEqual(invalid);
    expect(await deletePhoto(PHOTO, 'card-1')).toEqual(invalid);
    expect(await deletePhoto('p1', CARD)).toEqual(invalid);

    expect(createClient).not.toHaveBeenCalled();
    expect(client.from).not.toHaveBeenCalled();
  });
});
