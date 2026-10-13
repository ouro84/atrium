// app/api/generate/route.test.ts
// Route Handler LLM : validation, auth-avant-tout, résolution catégorie→
// élément, isolation smoke test (issue #58), délégation à createCardRecord
// (issue #107 — l'orchestration insert/rollback/images est testée dans
// lib/card-creation.test.ts, pas ici).

import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import type { NextRequest } from 'next/server';
import { makeSupabase, type MockSupabase } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/card-creation', () => ({ createCardRecord: vi.fn() }));
vi.mock('@/lib/mock-generate', () => ({ createMockCardRecord: vi.fn() }));

import { POST } from './route';
import { createClient } from '@/lib/supabase/server';
import { createCardRecord } from '@/lib/card-creation';
import { createMockCardRecord } from '@/lib/mock-generate';
import { SMOKE_TEST_CASCADE } from '@/lib/llm';

const USER = { id: 'user-1' };

function req(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return {
    json: async () => body,
    headers: new Headers(headers),
  } as unknown as NextRequest;
}

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

beforeEach(() => {
  vi.clearAllMocks();
  (createCardRecord as unknown as Mock).mockResolvedValue({ cardId: 'card-1', status: 'HAND' });
  (createMockCardRecord as unknown as Mock).mockResolvedValue({ cardId: 'mock-1', status: 'HAND' });
  delete process.env.GENERATE_MOCK_MODE;
});

describe('POST /api/generate', () => {
  it('I-40a : title manquant → 400', async () => {
    const res = await POST(req({ category: 'Tech' }));
    expect(res.status).toBe(400);
    expect(createCardRecord).not.toHaveBeenCalled();
  });

  it('I-40b : category vide/espaces → 400', async () => {
    const res = await POST(req({ title: 'Etagère', category: '   ' }));
    expect(res.status).toBe(400);
    expect(createCardRecord).not.toHaveBeenCalled();
  });

  it('I-41 : sans session → 401 ET createCardRecord PAS appelé (auth avant tout)', async () => {
    useSupabase(makeSupabase({ user: null }));

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Non authentifié' });
    expect(createCardRecord).not.toHaveBeenCalled();
  });

  it('I-48a : rareté invalide → 400, createCardRecord PAS appelé', async () => {
    useSupabase(makeSupabase({ user: USER }));
    const res = await POST(req({ title: 'Etagère', category: 'Bricolage', rarity: 'XR' }));
    expect(res.status).toBe(400);
    expect(createCardRecord).not.toHaveBeenCalled();
  });

  it('I-48b : durée ≤ 0 → 400', async () => {
    useSupabase(makeSupabase({ user: USER }));
    const res = await POST(req({ title: 'Etagère', category: 'Bricolage', durationHours: 0 }));
    expect(res.status).toBe(400);
  });

  it('I-48c : durée non numérique → 400', async () => {
    useSupabase(makeSupabase({ user: USER }));
    const res = await POST(req({ title: 'Etagère', category: 'Bricolage', durationHours: 'abc' }));
    expect(res.status).toBe(400);
  });

  it('I-48d : commentaire trop long (> 500) → 400', async () => {
    useSupabase(makeSupabase({ user: USER }));
    const res = await POST(req({ title: 'Etagère', category: 'Bricolage', comment: 'x'.repeat(501) }));
    expect(res.status).toBe(400);
  });

  it('I-58 : catégorie inconnue → 400, createCardRecord pas appelé', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: null }] }));

    const res = await POST(req({ title: 'Etagère', category: 'Astrologie' }));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Catégorie invalide');
    expect(createCardRecord).not.toHaveBeenCalled();
  });

  it('I-60 : erreur DB lors du lookup catégorie → 500', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: { message: 'db down' } }] }));

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('catégorie');
    expect(createCardRecord).not.toHaveBeenCalled();
  });

  it('I-49 : champs avancés valides → transmis à createCardRecord en opts', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

    const res = await POST(
      req({ title: 'Etagère', category: 'Bricolage', rarity: 'UR', durationHours: 5, comment: '  contexte  ' })
    );

    expect(res.status).toBe(201);
    expect(createCardRecord).toHaveBeenCalledWith(
      expect.anything(),
      'user-1',
      'Etagère',
      'Bricolage',
      'FIRE',
      { rarity: 'UR', durationHours: 5, comment: 'contexte' },
      expect.objectContaining({ startedAt: expect.any(Number) })
    );
  });

  it('U-142-32 : 400 si creatureFamily est hors domaine, sans appeler le LLM', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

    const res = await POST(req({
      title: 'Refaire le garage',
      category: 'Bricolage',
      creatureFamily: 'licorne',
    }));

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Famille de créature invalide' });
    expect(createCardRecord).not.toHaveBeenCalled();
  });

  it('U-142-33 : 400 si creatureRegister est hors domaine, sans appeler le LLM', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

    const res = await POST(req({
      title: 'Refaire le garage',
      category: 'Bricolage',
      creatureRegister: 'sinistre',
    }));

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Registre de créature invalide' });
    expect(createCardRecord).not.toHaveBeenCalled();
  });

  it('U-142-34 : transmet les deux surcharges valides à createCardRecord', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

    await POST(req({
      title: 'Refaire le garage',
      category: 'Bricolage',
      creatureFamily: 'objet-mecanique',
      creatureRegister: 'noble',
    }));

    expect(createCardRecord).toHaveBeenCalledWith(
      expect.anything(),
      'user-1',
      'Refaire le garage',
      'Bricolage',
      'FIRE',
      expect.objectContaining({ creatureFamily: 'objet-mecanique', creatureRegister: 'noble' }),
      expect.objectContaining({ startedAt: expect.any(Number) })
    );
  });

  it('U-142-35 : une chaîne vide vaut « laisser le tirage décider »', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

    await POST(req({
      title: 'Refaire le garage',
      category: 'Bricolage',
      creatureFamily: '',
      creatureRegister: '',
    }));

    const opts = (createCardRecord as unknown as Mock).mock.calls[0][5] as Record<string, unknown>;
    expect(opts.creatureFamily).toBeUndefined();
    expect(opts.creatureRegister).toBeUndefined();
  });

  it('I-47 : succès → 201 { cardId, status } renvoyés tels quels', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));
    (createCardRecord as unknown as Mock).mockResolvedValue({ cardId: 'card-1', status: 'HAND' });

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ cardId: 'card-1', status: 'HAND' });
  });

  it('I-64 : createCardRecord retourne DECK → réponse { status: DECK }', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));
    (createCardRecord as unknown as Mock).mockResolvedValue({ cardId: 'card-1', status: 'DECK' });

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ cardId: 'card-1', status: 'DECK' });
  });

  it('I-42 : createCardRecord retourne une erreur LLM → 503', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));
    (createCardRecord as unknown as Mock).mockResolvedValue({ error: 'Génération échouée', step: 'llm' });

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('Génération échouée');
  });

  it('I-43 : createCardRecord retourne une erreur non-LLM → 500', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));
    (createCardRecord as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données (carte)', step: 'card' });

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
  });

  describe('header x-smoke-test-token', () => {
    afterEach(() => {
      delete process.env.SMOKE_TEST_TOKEN;
    });

    it('I-61 : token correct → createCardRecord forcé sur SMOKE_TEST_CASCADE', async () => {
      process.env.SMOKE_TEST_TOKEN = 'secret';
      useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

      await POST(req({ title: 'Etagère', category: 'Bricolage' }, { 'x-smoke-test-token': 'secret' }));

      expect(createCardRecord).toHaveBeenCalledWith(
        expect.anything(), 'user-1', 'Etagère', 'Bricolage', 'FIRE', {},
        expect.objectContaining({ models: [...SMOKE_TEST_CASCADE], startedAt: expect.any(Number) })
      );
    });

    it('I-62 : token incorrect → pas d’override', async () => {
      process.env.SMOKE_TEST_TOKEN = 'secret';
      useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

      await POST(req({ title: 'Etagère', category: 'Bricolage' }, { 'x-smoke-test-token': 'wrong' }));

      expect(createCardRecord).toHaveBeenCalledWith(
        expect.anything(), 'user-1', 'Etagère', 'Bricolage', 'FIRE', {},
        expect.objectContaining({ startedAt: expect.any(Number) })
      );
    });

    it('I-63 : SMOKE_TEST_TOKEN non configuré → header ignoré (fail-closed)', async () => {
      delete process.env.SMOKE_TEST_TOKEN;
      useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

      await POST(req({ title: 'Etagère', category: 'Bricolage' }, { 'x-smoke-test-token': '' }));

      expect(createCardRecord).toHaveBeenCalledWith(
        expect.anything(), 'user-1', 'Etagère', 'Bricolage', 'FIRE', {},
        expect.objectContaining({ startedAt: expect.any(Number) })
      );
    });
  });

  describe('GENERATE_MOCK_MODE (dev-only)', () => {
    afterEach(() => {
      delete process.env.GENERATE_MOCK_MODE;
      vi.unstubAllEnvs();
    });

    it('GENERATE_MOCK_MODE=true → délègue à createMockCardRecord (type/catégorie résolus), jamais createCardRecord', async () => {
      process.env.GENERATE_MOCK_MODE = 'true';
      useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

      const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

      expect(res.status).toBe(201);
      expect(await res.json()).toEqual({ cardId: 'mock-1', status: 'HAND' });
      expect(createMockCardRecord).toHaveBeenCalledWith(expect.anything(), 'user-1', 'Bricolage', 'FIRE', undefined);
      expect(createCardRecord).not.toHaveBeenCalled();
    });

    it('rareté forcée (Options avancées) → transmise à createMockCardRecord', async () => {
      process.env.GENERATE_MOCK_MODE = 'true';
      useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

      await POST(req({ title: 'Etagère', category: 'Bricolage', rarity: 'LR' }));

      expect(createMockCardRecord).toHaveBeenCalledWith(expect.anything(), 'user-1', 'Bricolage', 'FIRE', 'LR');
    });

    it('createMockCardRecord en erreur → 500', async () => {
      process.env.GENERATE_MOCK_MODE = 'true';
      (createMockCardRecord as unknown as Mock).mockResolvedValue({ error: 'Mock : insert carte échoué' });
      useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

      const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: 'Mock : insert carte échoué' });
    });

    it('GENERATE_MOCK_MODE absent → comportement normal (createCardRecord)', async () => {
      useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

      await POST(req({ title: 'Etagère', category: 'Bricolage' }));

      expect(createMockCardRecord).not.toHaveBeenCalled();
      expect(createCardRecord).toHaveBeenCalled();
    });

    it('GENERATE_MOCK_MODE=true mais NODE_ENV=production → ignoré (fail-closed)', async () => {
      process.env.GENERATE_MOCK_MODE = 'true';
      vi.stubEnv('NODE_ENV', 'production');
      useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));

      await POST(req({ title: 'Etagère', category: 'Bricolage' }));

      expect(createMockCardRecord).not.toHaveBeenCalled();
      expect(createCardRecord).toHaveBeenCalled();
    });
  });
});
