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
