// app/api/generate/route.test.ts
// Intégration du Route Handler LLM : matrice de statut + compensation
// (tout-ou-rien) + ordre auth-avant-LLM. Mock Supabase + generateCard.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import type { NextRequest } from 'next/server';
import { makeSupabase, type MockSupabase } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/gemini', () => ({ generateCard: vi.fn() }));

import { POST } from './route';
import { createClient } from '@/lib/supabase/server';
import { generateCard } from '@/lib/gemini';

const USER = { id: 'user-1' };

const GENERATED = {
  card: {
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    name_base: 'Titan',
    lore_base: 'Lore',
    name_nv1: null,
    lore_nv1: null,
    name_nv2: null,
    lore_nv2: null,
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    attack_2_name: null,
    attack_2_dmg: null,
    image_prompt: 'img',
  },
  quests: [{ sequence_order: 1, title: 'Q', instruction_details: 'D' }],
  materials: [{ name: 'Perceuse', quantity: '1' }],
};

function req(body: unknown): NextRequest {
  return { json: async () => body } as unknown as NextRequest;
}

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

beforeEach(() => {
  vi.clearAllMocks();
  (generateCard as unknown as Mock).mockResolvedValue(GENERATED);
});

describe('POST /api/generate', () => {
  it('I-40a : title manquant → 400', async () => {
    const res = await POST(req({ category: 'Tech' }));
    expect(res.status).toBe(400);
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-40b : category vide/espaces → 400', async () => {
    const res = await POST(req({ title: 'Etagère', category: '   ' }));
    expect(res.status).toBe(400);
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-41 : sans session → 401 ET generateCard PAS appelé (auth avant LLM)', async () => {
    useSupabase(makeSupabase({ user: null }));

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Non authentifié' });
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-42 : generateCard échoue → 503', async () => {
    useSupabase(makeSupabase({ user: USER }));
    (generateCard as unknown as Mock).mockRejectedValue(new Error('LLM down'));

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(503);
  });

  it('I-43 : insert carte échoue → 500 (carte)', async () => {
    useSupabase(
      makeSupabase({ user: USER, responses: [{ data: null, error: { message: 'x' } }] })
    );

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('carte');
  });

  it('I-44 : insert quêtes échoue → carte supprimée + 500 (quêtes)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { id: 'card-1' }, error: null }, // insert card .select().single()
        { error: { message: 'quests fail' } }, // insert quests
        { error: null }, // delete card (compensation)
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('quêtes');
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('I-45 : insert matériaux échoue → carte supprimée + 500 (matériaux)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { id: 'card-1' }, error: null }, // insert card
        { error: null }, // insert quests
        { error: { message: 'mat fail' } }, // insert materials
        { error: null }, // delete card
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('matériaux');
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('I-47 : succès → 201 { cardId }, statut DECK + user_id attachés', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { id: 'card-1' }, error: null },
        { error: null },
        { error: null },
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ cardId: 'card-1' });
    expect(client._builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'DECK', user_id: 'user-1' })
    );
    expect(generateCard).toHaveBeenCalledWith('Etagère', 'Bricolage');
  });
});
