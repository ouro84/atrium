import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const URL = process.env.SUPABASE_LOCAL_URL ?? 'http://127.0.0.1:54321';
const ANON = process.env.SUPABASE_LOCAL_ANON_KEY ?? '';
const SERVICE = process.env.SUPABASE_LOCAL_SERVICE_KEY ?? '';
const RUN = ANON !== '' && SERVICE !== '';

const admin = () => createClient(URL, SERVICE, { auth: { autoRefreshToken: false, persistSession: false } });

async function makeUser(email: string): Promise<{ id: string; client: SupabaseClient }> {
  const a = admin();
  const { data, error } = await a.auth.admin.createUser({
    email,
    password: 'password123',
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(error?.message ?? 'createUser failed');
  const client = createClient(URL, ANON);
  const { error: signInErr } = await client.auth.signInWithPassword({ email, password: 'password123' });
  if (signInErr) throw new Error(signInErr.message);
  return { id: data.user.id, client };
}

describe.skipIf(!RUN)('RLS isolation', () => {
  let userA: { id: string; client: SupabaseClient };
  let userB: { id: string; client: SupabaseClient };
  let cardId: string;

  beforeAll(async () => {
    userA = await makeUser(`a-${Date.now()}@test.local`);
    userB = await makeUser(`b-${Date.now()}@test.local`);
    const { data, error } = await userA.client
      .from('cards')
      .insert({
        user_id: userA.id,
        status: 'DECK',
        type: 'METAL',
        rarity: 'SR',
        hp: 10,
        image_prompt_base: 'a metal creature',
        name_base: 'Carte de A',
        lore_base: 'lore',
        attack_1_name: 'Coup',
        attack_1_dmg: 10,
      })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message ?? 'insert failed');
    cardId = data.id;
  });

  afterAll(async () => {
    const a = admin();
    await a.from('cards').delete().eq('user_id', userA.id);
    await a.auth.admin.deleteUser(userA.id);
    await a.auth.admin.deleteUser(userB.id);
  });

  it('B ne peut pas LIRE la carte de A', async () => {
    const { data } = await userB.client.from('cards').select('*').eq('id', cardId);
    expect(data).toEqual([]);
  });

  it('A peut lire sa propre carte', async () => {
    const { data } = await userA.client.from('cards').select('*').eq('id', cardId);
    expect(data?.length).toBe(1);
  });

  it('B ne peut pas MODIFIER la carte de A', async () => {
    await userB.client.from('cards').update({ status: 'HAND' }).eq('id', cardId);
    const { data } = await userA.client.from('cards').select('status').eq('id', cardId).single();
    expect(data?.status).toBe('DECK');
  });

  it('B ne peut pas SUPPRIMER la carte de A', async () => {
    const { count } = await userB.client
      .from('cards')
      .delete({ count: 'exact' })
      .eq('id', cardId);
    expect(count ?? 0).toBe(0);
  });
});

describe.skipIf(!RUN)('RLS categories (per-user, issue #88)', () => {
  let userA: { id: string; client: SupabaseClient };
  let userB: { id: string; client: SupabaseClient };
  let categoryId: string;

  beforeAll(async () => {
    userA = await makeUser(`cat-a-${Date.now()}@test.local`);
    userB = await makeUser(`cat-b-${Date.now()}@test.local`);
    const { data, error } = await userA.client
      .from('categories')
      .insert({ name: `Test-${Date.now()}`, element: 'METAL', user_id: userA.id })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message ?? 'insert failed');
    categoryId = data.id;
  });

  afterAll(async () => {
    const a = admin();
    await a.from('categories').delete().eq('user_id', userA.id);
    await a.from('categories').delete().eq('user_id', userB.id);
    await a.auth.admin.deleteUser(userA.id);
    await a.auth.admin.deleteUser(userB.id);
  });

  it('un nouvel utilisateur reçoit automatiquement les 10 catégories par défaut (trigger de seed)', async () => {
    const { data } = await userB.client.from('categories').select('name');
    expect(data?.length).toBe(10);
    expect(data?.map((c: { name: string }) => c.name)).toContain('Bricolage');
  });

  it('A peut lire sa propre catégorie créée manuellement', async () => {
    const { data } = await userA.client.from('categories').select('*').eq('id', categoryId);
    expect(data?.length).toBe(1);
  });

  it('B ne peut pas lire la catégorie de A', async () => {
    const { data } = await userB.client.from('categories').select('*').eq('id', categoryId);
    expect(data).toEqual([]);
  });

  it('B ne peut pas modifier la catégorie de A', async () => {
    await userB.client.from('categories').update({ is_active: false }).eq('id', categoryId);
    const { data } = await userA.client.from('categories').select('is_active').eq('id', categoryId).single();
    expect(data?.is_active).toBe(true);
  });

  it('un client anonyme ne peut pas lire les catégories', async () => {
    const anonClient = createClient(URL, ANON);
    const { data } = await anonClient.from('categories').select('*').eq('id', categoryId);
    expect(data).toEqual([]);
  });
});

describe.skipIf(!RUN)('RLS card_photos + bucket card-journal (RG-23, issue #161)', () => {
  let userA: { id: string; client: SupabaseClient };
  let userB: { id: string; client: SupabaseClient };
  let cardId: string;
  let secondCardId: string;
  let path: string;

  const insertCard = async (name: string): Promise<string> => {
    const { data: card, error: cardError } = await userA.client
      .from('cards')
      .insert({
        user_id: userA.id,
        status: 'HAND',
        type: 'METAL',
        rarity: 'SR',
        hp: 10,
        image_prompt_base: 'a metal creature',
        name_base: name,
        lore_base: 'lore',
        attack_1_name: 'Coup',
        attack_1_dmg: 10,
      })
      .select()
      .single();
    if (cardError || !card) throw new Error(cardError?.message ?? 'card insert failed');
    return card.id;
  };

  beforeAll(async () => {
    userA = await makeUser(`photo-a-${Date.now()}@test.local`);
    userB = await makeUser(`photo-b-${Date.now()}@test.local`);
    cardId = await insertCard('Carte photo de A');
    secondCardId = await insertCard('Seconde carte photo de A');
    path = `${userA.id}/${cardId}/photo-1.webp`;

    const { error: uploadError } = await userA.client.storage
      .from('card-journal')
      .upload(path, new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' }), { contentType: 'image/webp' });
    if (uploadError) throw new Error(uploadError.message);

    const { error: rowError } = await userA.client
      .from('card_photos')
      .insert({ card_id: cardId, user_id: userA.id, storage_path: path, width: 10, height: 10 });
    if (rowError) throw new Error(rowError.message);
  });

  afterAll(async () => {
    const a = admin();
    if (userA) {
      for (const id of [cardId, secondCardId]) {
        if (!id) continue;
        const { data: objects } = await a.storage.from('card-journal').list(`${userA.id}/${id}`);
        const paths = (objects ?? []).map(o => `${userA.id}/${id}/${o.name}`);
        if (paths.length > 0) await a.storage.from('card-journal').remove(paths);
      }
      await a.from('cards').delete().eq('user_id', userA.id);
      await a.auth.admin.deleteUser(userA.id);
    }
    if (userB) await a.auth.admin.deleteUser(userB.id);
  });

  it('A lit sa photo via une URL signée', async () => {
    const { data, error } = await userA.client.storage.from('card-journal').createSignedUrl(path, 60);
    expect(error).toBeNull();
    const res = await fetch(data!.signedUrl);
    expect(res.status).toBe(200);
  });

  it("l'URL publique non signée ne sert pas la photo (bucket privé)", async () => {
    const res = await fetch(`${URL}/storage/v1/object/public/card-journal/${path}`);
    expect(res.ok).toBe(false);
  });

  it('B ne peut ni télécharger ni signer la photo de A', async () => {
    const download = await userB.client.storage.from('card-journal').download(path);
    expect(download.error).not.toBeNull();
    const signed = await userB.client.storage.from('card-journal').createSignedUrl(path, 60);
    expect(signed.data?.signedUrl).toBeUndefined();
  });

  it('B ne peut pas écrire dans le dossier de A', async () => {
    const { error } = await userB.client.storage
      .from('card-journal')
      .upload(`${userA.id}/${cardId}/intrus.webp`, new Blob([new Uint8Array([9])], { type: 'image/webp' }), {
        contentType: 'image/webp',
      });
    expect(error).not.toBeNull();
  });

  it('B ne lit pas les lignes card_photos de A', async () => {
    const { data } = await userB.client.from('card_photos').select('*').eq('card_id', cardId);
    expect(data).toEqual([]);
  });

  it('B ne peut pas rattacher une photo à la carte de A, même avec son propre user_id', async () => {
    const { error } = await userB.client
      .from('card_photos')
      .insert({ card_id: cardId, user_id: userB.id, storage_path: `${userB.id}/${cardId}/x.webp` });
    expect(error).not.toBeNull();
  });

  it('B ne peut ni modifier ni supprimer la ligne card_photos de A', async () => {
    await userB.client.from('card_photos').update({ caption: 'piratée' }).eq('storage_path', path);
    await userB.client.from('card_photos').delete().eq('storage_path', path);
    const { data } = await userA.client.from('card_photos').select('caption').eq('storage_path', path);
    expect(data).toHaveLength(1);
    expect(data?.[0]?.caption).toBeNull();
  });

  it("B ne peut ni écraser ni supprimer l'objet de A", async () => {
    const overwrite = await userB.client.storage
      .from('card-journal')
      .upload(path, new Blob([new Uint8Array([7, 7, 7, 7, 7])], { type: 'image/webp' }), {
        contentType: 'image/webp',
        upsert: true,
      });
    expect(overwrite.error).not.toBeNull();
    await userB.client.storage.from('card-journal').remove([path]);

    const { data, error } = await userA.client.storage.from('card-journal').download(path);
    expect(error).toBeNull();
    expect(data?.size).toBe(3);
  });

  it('une légende de plus de 280 caractères est refusée', async () => {
    const { error } = await userA.client
      .from('card_photos')
      .update({ caption: 'x'.repeat(281) })
      .eq('storage_path', path);
    expect(error).not.toBeNull();
  });

  it("A ne peut pas déplacer une photo vers une autre de ses cartes (contournement du quota)", async () => {
    const { error } = await userA.client
      .from('card_photos')
      .update({ card_id: secondCardId })
      .eq('storage_path', path);
    expect(error?.message).toContain('card_photos_immutable_columns');
  });

  it("un storage_path hors du dossier {user}/{carte}/ est refusé", async () => {
    const { error } = await userA.client
      .from('card_photos')
      .insert({ card_id: secondCardId, user_id: userA.id, storage_path: `${userA.id}/${cardId}/mauvais-dossier.webp` });
    expect(error).not.toBeNull();
  });

  it('le trigger refuse la 13e photo (quota RG-23)', async () => {
    // 1 ligne posée en beforeAll : on en ajoute 11 pour atteindre 12.
    const rows = Array.from({ length: 11 }, (_, i) => ({
      card_id: cardId,
      user_id: userA.id,
      storage_path: `${userA.id}/${cardId}/quota-${i}.webp`,
    }));
    const { error: fillError } = await userA.client.from('card_photos').insert(rows);
    expect(fillError).toBeNull();

    const { error } = await userA.client
      .from('card_photos')
      .insert({ card_id: cardId, user_id: userA.id, storage_path: `${userA.id}/${cardId}/quota-13.webp` });
    expect(error?.message).toContain('card_photos_quota_exceeded');
  });
});

describe.skipIf(!RUN)('RLS dodojo_connections + colonnes Dodojo (RG-25, issue #151)', () => {
  let userA: { id: string; client: SupabaseClient };
  let userB: { id: string; client: SupabaseClient };

  const connection = (userId: string) => ({
    user_id: userId,
    client_id: 'client-test',
    access_token_enc: 'v1.iv.ct.tag',
    refresh_token_enc: 'v1.iv2.ct2.tag2',
    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    status: 'connected',
  });

  beforeAll(async () => {
    userA = await makeUser(`dodojo-a-${Date.now()}@test.local`);
    userB = await makeUser(`dodojo-b-${Date.now()}@test.local`);
    // user_id omis : la valeur par défaut auth.uid() s'applique.
    const { error } = await userA.client.from('dodojo_connections').insert({
      client_id: 'client-test',
      access_token_enc: 'v1.iv.ct.tag',
      refresh_token_enc: 'v1.iv2.ct2.tag2',
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      status: 'connected',
    });
    if (error) throw new Error(error.message);
  });

  afterAll(async () => {
    const a = admin();
    await a.auth.admin.deleteUser(userA.id);
    await a.auth.admin.deleteUser(userB.id);
  });

  it('A lit sa propre connexion', async () => {
    const { data, error } = await userA.client.from('dodojo_connections').select('user_id, status');
    expect(error).toBeNull();
    expect(data).toEqual([{ user_id: userA.id, status: 'connected' }]);
  });

  it('B ne lit pas la connexion de A', async () => {
    const { data, error } = await userB.client.from('dodojo_connections').select('*').eq('user_id', userA.id);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('B ne peut pas créer une connexion au nom de A', async () => {
    const { error } = await userB.client.from('dodojo_connections').insert(connection(userA.id));
    expect(error).not.toBeNull();
  });

  it('B ne peut ni modifier ni supprimer la connexion de A', async () => {
    const upd = await userB.client
      .from('dodojo_connections')
      .update({ status: 'reconnect' }, { count: 'exact' })
      .eq('user_id', userA.id);
    expect(upd.count ?? 0).toBe(0);
    const del = await userB.client.from('dodojo_connections').delete({ count: 'exact' }).eq('user_id', userA.id);
    expect(del.count ?? 0).toBe(0);
    const { data } = await admin().from('dodojo_connections').select('status').eq('user_id', userA.id).single();
    expect(data).toEqual({ status: 'connected' });
  });

  it('refuse un statut hors domaine', async () => {
    const { error } = await userA.client
      .from('dodojo_connections')
      .update({ status: 'expired' })
      .eq('user_id', userA.id);
    expect(error).not.toBeNull();
  });

  it('quests et quest_steps portent les colonnes Dodojo', async () => {
    for (const table of ['quests', 'quest_steps']) {
      const { error } = await admin()
        .from(table)
        .select('dodojo_task_id, dodojo_sent_at, synced_from_dodojo_at')
        .limit(1);
      expect(error, table).toBeNull();
    }
  });

  it('supprimer le compte supprime la connexion (cascade)', async () => {
    const temp = await makeUser(`dodojo-c-${Date.now()}@test.local`);
    const { error } = await temp.client.from('dodojo_connections').insert(connection(temp.id));
    expect(error).toBeNull();
    await admin().auth.admin.deleteUser(temp.id);
    const { data } = await admin().from('dodojo_connections').select('user_id').eq('user_id', temp.id);
    expect(data).toEqual([]);
  });
});
