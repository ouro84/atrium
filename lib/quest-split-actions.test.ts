// lib/quest-split-actions.test.ts
// RG-24 (issue #162) : la proposition relit l'éligibilité, construit le
// contexte de la fiche, n'écrit RIEN en base et traduit tout échec LLM en
// « Découpage impossible pour le moment — réessaie. ». LLM moqué.
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/llm', () => ({ generateQuestSplit: vi.fn() }));

import { proposeQuestSplit } from '@/lib/quest-split-actions';
import { SPLIT_MESSAGES } from '@/lib/quest-split';
import { generateQuestSplit } from '@/lib/llm';
import { createClient } from '@/lib/supabase/server';

const generate = generateQuestSplit as unknown as Mock;
const GUARD_OK = (cards: Record<string, unknown> = {}) => ({
  data: {
    card_id: 'c1', title: 'Poser le carrelage', instruction_details: 'Mural 30x60', is_completed: false,
    cards: { status: 'HAND', origin_title: 'Salle de bain', name_base: 'Titan', category: 'Bricolage', ...cards },
    quest_steps: [],
  },
});
const QUESTS = { data: [{ id: 'q0', title: 'Démonter la baignoire' }, { id: 'q1', title: 'Poser le carrelage' }] };

function use(responses: NonNullable<Parameters<typeof makeSupabase>[0]>['responses']): MockSupabase {
  const client = makeSupabase({ user: { id: 'user-1' }, responses });
  (createClient as unknown as Mock).mockResolvedValue(client);
  return client;
}

function expectNoWrite(client: MockSupabase) {
  expect(client._builder.insert).not.toHaveBeenCalled();
  expect(client._builder.update).not.toHaveBeenCalled();
  expect(client._builder.delete).not.toHaveBeenCalled();
}

beforeEach(() => vi.clearAllMocks());

describe('proposeQuestSplit', () => {
  it('quête éligible → libellés proposés, contexte de la fiche, aucune écriture', async () => {
    generate.mockResolvedValue(['Poncer le mur', 'Poser la colle']);
    const client = use([GUARD_OK(), QUESTS]);
    expect(await proposeQuestSplit('q1', 'c1')).toEqual({ steps: ['Poncer le mur', 'Poser la colle'] });
    expect(generate).toHaveBeenCalledWith(
      {
        projectTitle: 'Salle de bain', category: 'Bricolage', questTitle: 'Poser le carrelage',
        questDetails: 'Mural 30x60', otherQuestTitles: ['Démonter la baignoire'],
      },
      { startedAt: expect.any(Number) }
    );
    expect(client._builder.eq).toHaveBeenCalledWith('card_id', 'c1');
    expect(client._builder.order).toHaveBeenCalledWith('sequence_order');
    expectNoWrite(client);
  });

  it('carte sans origin_title → titre du projet = name_base', async () => {
    generate.mockResolvedValue(['Poncer', 'Coller']);
    use([GUARD_OK({ origin_title: null }), QUESTS]);
    await proposeQuestSplit('q1', 'c1');
    expect(generate.mock.calls[0][0].projectTitle).toBe('Titan');
  });

  it('quête inéligible → message de la fiche, aucun appel LLM', async () => {
    const client = use([{ data: { ...GUARD_OK().data, is_completed: true } }]);
    expect(await proposeQuestSplit('q1', 'c1')).toEqual({ error: SPLIT_MESSAGES.ineligible });
    expect(generate).not.toHaveBeenCalled();
    expectNoWrite(client);
  });

  it('échec ou sortie invalide du LLM → « Découpage impossible pour le moment — réessaie. », loggé', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    generate.mockRejectedValue(new Error('Découpage invalide (validation)'));
    const client = use([GUARD_OK(), QUESTS]);
    expect(await proposeQuestSplit('q1', 'c1')).toEqual({ error: SPLIT_MESSAGES.failed });
    expect(log).toHaveBeenCalled();
    expect(generate).toHaveBeenCalledTimes(1);
    expectNoWrite(client);
    log.mockRestore();
  });

  it('lecture des autres quêtes en échec → message d’échec, aucun appel LLM', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    use([GUARD_OK(), { data: null, error: { message: 'boom' } }]);
    expect(await proposeQuestSplit('q1', 'c1')).toEqual({ error: SPLIT_MESSAGES.failed });
    expect(generate).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('sans session → erreur, aucune requête', async () => {
    const client = makeSupabase({ user: null });
    (createClient as unknown as Mock).mockResolvedValue(client);
    expect('error' in (await proposeQuestSplit('q1', 'c1'))).toBe(true);
    expect(client.from).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
  });
});

describe('surface Server Actions', () => {
  it("lib/quest-split-actions n'exporte que proposeQuestSplit (aucun helper appelable)", async () => {
    const mod = await import('@/lib/quest-split-actions');
    expect(Object.keys(mod)).toEqual(['proposeQuestSplit']);
  });
});
