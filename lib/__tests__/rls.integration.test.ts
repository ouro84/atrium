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

describe.skipIf(!RUN)('RLS categories (global, authenticated-only)', () => {
  let user: { id: string; client: SupabaseClient };
  let categoryId: string;

  beforeAll(async () => {
    user = await makeUser(`cat-${Date.now()}@test.local`);
    const { data, error } = await user.client
      .from('categories')
      .insert({ name: `Test-${Date.now()}`, element: 'METAL' })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message ?? 'insert failed');
    categoryId = data.id;
  });

  afterAll(async () => {
    const a = admin();
    await a.from('categories').delete().eq('id', categoryId);
    await a.auth.admin.deleteUser(user.id);
  });

  it('un utilisateur authentifié peut lire les catégories', async () => {
    const { data } = await user.client.from('categories').select('*').eq('id', categoryId);
    expect(data?.length).toBe(1);
  });

  it('un client anonyme (non authentifié) ne peut pas lire les catégories', async () => {
    const anonClient = createClient(URL, ANON);
    const { data } = await anonClient.from('categories').select('*').eq('id', categoryId);
    expect(data).toEqual([]);
  });
});
