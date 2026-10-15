// app/api/quest-split/route.test.ts
// Route Handler de la proposition de découpage (RG-24, issue #162) : validation
// du corps, auth, délégation à proposeQuestSplit, codes 200 / 400 / 401 / 422.
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import type { NextRequest } from 'next/server';
import { makeSupabase } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/quest-split-proposal', () => ({ proposeQuestSplit: vi.fn() }));

import { POST, maxDuration } from './route';
import { createClient } from '@/lib/supabase/server';
import { proposeQuestSplit } from '@/lib/quest-split-proposal';

const propose = proposeQuestSplit as unknown as Mock;

function req(body: unknown): NextRequest {
  return { json: async () => body } as unknown as NextRequest;
}

beforeEach(() => {
  vi.clearAllMocks();
  propose.mockResolvedValue({ steps: ['Poncer', 'Coller'] });
});

describe('POST /api/quest-split', () => {
  it.each([
    ['corps vide', {}],
    ['questId manquant', { cardId: 'c1' }],
    ['cardId manquant', { questId: 'q1' }],
    ['questId blanc', { questId: '   ', cardId: 'c1' }],
    ['cardId blanc', { questId: 'q1', cardId: '' }],
    ['ids non textuels', { questId: 1, cardId: 2 }],
  ])('%s → 400, aucune proposition', async (_name, body) => {
    const res = await POST(req(body));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'questId et cardId sont requis' });
    expect(propose).not.toHaveBeenCalled();
  });

  it('corps JSON illisible → 400 loggé', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = { json: async () => { throw new Error('bad json'); } } as unknown as NextRequest;
    const res = await POST(bad);
    expect(res.status).toBe(400);
    expect(log).toHaveBeenCalled();
    expect(propose).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('sans session → 401 et proposeQuestSplit PAS appelé', async () => {
    (createClient as unknown as Mock).mockResolvedValue(makeSupabase({ user: null }));
    const res = await POST(req({ questId: 'q1', cardId: 'c1' }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Non authentifié' });
    expect(propose).not.toHaveBeenCalled();
  });

  it('proposition → 200 { steps }, client et ids transmis', async () => {
    const client = makeSupabase({ user: { id: 'user-1' } });
    (createClient as unknown as Mock).mockResolvedValue(client);
    const res = await POST(req({ questId: 'q1', cardId: 'c1' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ steps: ['Poncer', 'Coller'] });
    expect(propose).toHaveBeenCalledWith(client, 'q1', 'c1', expect.any(Number));
  });

  it('{ error } → 422 { error }', async () => {
    (createClient as unknown as Mock).mockResolvedValue(makeSupabase({ user: { id: 'user-1' } }));
    propose.mockResolvedValue({ error: 'Découpage impossible pour le moment — réessaie.' });
    const res = await POST(req({ questId: 'q1', cardId: 'c1' }));
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: 'Découpage impossible pour le moment — réessaie.' });
  });

  it('maxDuration = 120', () => {
    expect(maxDuration).toBe(120);
  });
});
