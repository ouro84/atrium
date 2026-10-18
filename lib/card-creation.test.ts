// lib/card-creation.test.ts
// createCardRecord : orchestration de création de carte (LLM → insert card/
// quests/quest_steps/materials, tout-ou-rien, placement HAND/DECK — RG-01/
// RG-02, issue #104 — écriture des colonnes category/origin_* pour le futur
// bouton Régénérer — issue #107, génération d'images différée via after() —
// issue #94). Extrait de app/api/generate/route.ts pour être réutilisable
// par regenerateCard (lib/actions.ts).

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/llm', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/llm')>();
  return { ...actual, generateCard: vi.fn() };
});
vi.mock('@/lib/stage-image', () => ({ renderAndStoreStageImage: vi.fn() }));
vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/server')>();
  return { ...actual, after: vi.fn() };
});

import { createCardRecord, fuseCreatureIdentity, replaceCardContent } from './card-creation';
import { generateCard } from '@/lib/llm';
import { renderAndStoreStageImage } from '@/lib/stage-image';
import { after } from 'next/server';
import { resolveCreatureDesign } from '@/lib/creature-design';

async function runDeferredAfterTask(): Promise<void> {
  const task = (after as unknown as Mock).mock.calls.at(-1)?.[0] as (() => Promise<void>) | undefined;
  await task?.();
}

const GENERATED = {
  card: {
    rarity: 'SSR',
    hp: 40,
    name_base: 'Titan',
    lore_base: 'Lore',
    name_nv1: 'Titan II',
    lore_nv1: 'Lore 2',
    image_prompt_nv1: 'larger',
    name_nv2: 'Titan III',
    lore_nv2: 'Lore 3',
    image_prompt_nv2: 'huge',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    attack_2_name: null,
    attack_2_dmg: null,
    creature_identity: 'stocky slate-grey creature',
    image_prompt_base: 'img',
  },
  quests: [{ sequence_order: 1, title: 'Q', instruction_details: 'D' }],
  materials: [{ name: 'Perceuse', quantity: '1' }],
};

beforeEach(() => {
  vi.clearAllMocks();
  (generateCard as unknown as Mock).mockResolvedValue(GENERATED);
  (renderAndStoreStageImage as unknown as Mock).mockResolvedValue({ ok: true });
});

describe('createCardRecord', () => {
  it('generateCard échoue → { error, step: "llm" }, aucune requête DB', async () => {
    (generateCard as unknown as Mock).mockRejectedValue(new Error('LLM down'));
    const client = makeSupabase({});

    const res = await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(res).toEqual({ error: expect.stringContaining('Génération indisponible'), step: 'llm' });
    expect(client.from).not.toHaveBeenCalled();
  });

  it('insert carte échoue → { error, step: "card" }', async () => {
    const client = makeSupabase({
      responses: [{ count: 0 }, { data: null, error: { message: 'x' } }],
    });

    const res = await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(res).toEqual({ error: 'Erreur base de données (carte)', step: 'card' });
  });

  it('succès, Exposition non pleine → { cardId, status: HAND }, insert avec category/origin_*', async () => {
    const client = makeSupabase({
      responses: [
        { count: 0 }, // HAND count
        { data: { id: 'card-1' }, error: null }, // insert card
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null }, // insert quests
        { error: null }, // insert materials
      ],
    });

    const res = await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {
      rarity: 'UR',
      durationHours: 5,
      comment: 'contexte',
    });

    expect(res).toEqual({ cardId: 'card-1', status: 'HAND' });
    expect(client._builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'HAND',
        user_id: 'user-1',
        type: 'FIRE',
        category: 'Bricolage',
        origin_title: 'Etagère',
        origin_rarity_override: 'UR',
        origin_duration_hours: 5,
        origin_comment: 'contexte',
      })
    );
  });

  it('Exposition pleine (5 HAND) → { cardId, status: DECK }', async () => {
    const client = makeSupabase({
      responses: [
        { count: 5 },
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });

    const res = await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(res).toEqual({ cardId: 'card-1', status: 'DECK' });
  });

  it('sans options avancées → origin_rarity_override/origin_duration_hours/origin_comment = null', async () => {
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });

    await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(client._builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        origin_rarity_override: null,
        origin_duration_hours: null,
        origin_comment: null,
      })
    );
  });

  it('insert quêtes échoue → carte supprimée + { error, step: "quests" }', async () => {
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'card-1' }, error: null },
        { error: { message: 'quests fail' } },
        { error: null }, // delete card (compensation)
      ],
    });

    const res = await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(res).toEqual({ error: 'Erreur base de données (quêtes)', step: 'quests' });
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('insert matériaux échoue → carte supprimée + { error, step: "materials" }', async () => {
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: { message: 'mat fail' } },
        { error: null },
      ],
    });

    const res = await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(res).toEqual({ error: 'Erreur base de données (matériaux)', step: 'materials' });
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('quêtes avec sous-étapes → insert quest_steps mappé par sequence_order', async () => {
    (generateCard as unknown as Mock).mockResolvedValue({
      ...GENERATED,
      quests: [
        {
          sequence_order: 1,
          title: 'Q',
          instruction_details: 'D',
          steps: [
            { sequence_order: 1, label: 'Sous-étape 1' },
            { sequence_order: 2, label: 'Sous-étape 2' },
          ],
        },
      ],
    });
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null }, // insert quest_steps
        { error: null }, // insert materials
      ],
    });

    const res = await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(res).toEqual({ cardId: 'card-1', status: 'HAND' });
    expect(client._builder.insert).toHaveBeenCalledWith([
      { sequence_order: 1, label: 'Sous-étape 1', quest_id: 'quest-1' },
      { sequence_order: 2, label: 'Sous-étape 2', quest_id: 'quest-1' },
    ]);
  });

  it('insert quest_steps échoue → carte supprimée + { error, step: "quest_steps" }', async () => {
    (generateCard as unknown as Mock).mockResolvedValue({
      ...GENERATED,
      quests: [
        {
          sequence_order: 1,
          title: 'Q',
          instruction_details: 'D',
          steps: [{ sequence_order: 1, label: 'Sous-étape 1' }],
        },
      ],
    });
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: { message: 'steps fail' } },
        { error: null },
      ],
    });

    const res = await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(res).toEqual({ error: 'Erreur base de données (sous-étapes)', step: 'quest_steps' });
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('run transmis à generateCard', async () => {
    const run = { models: [{ provider: 'gemini' as const, id: 'x' }], startedAt: 123 };
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });

    await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {}, run);

    const design = resolveCreatureDesign({ title: 'Etagère', element: 'FIRE' });
    expect(generateCard).toHaveBeenCalledWith('Etagère', 'Bricolage', 'FIRE', design, {}, run);
  });

  it('images écrites stade par stade, différées après la réponse (#194)', async () => {
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });

    const res = await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});
    expect(renderAndStoreStageImage).not.toHaveBeenCalled(); // différé (issue #94)

    await runDeferredAfterTask();

    expect(res).toEqual({ cardId: 'card-1', status: 'HAND' });
    const design = resolveCreatureDesign({ title: 'Etagère', element: 'FIRE' });
    // Le type de la carte est transmis (couleur de la clé chroma, issue #188).
    const stageDesign = { family: design.family, register: design.register, type: 'FIRE' };
    expect(renderAndStoreStageImage).toHaveBeenCalledTimes(3);
    expect(renderAndStoreStageImage).toHaveBeenCalledWith(client, 'card-1', 'base', 'stocky slate-grey creature, img', expect.objectContaining(stageDesign), undefined);
    expect(renderAndStoreStageImage).toHaveBeenCalledWith(client, 'card-1', 'nv1', 'stocky slate-grey creature, larger', expect.objectContaining(stageDesign), undefined);
    expect(renderAndStoreStageImage).toHaveBeenCalledWith(client, 'card-1', 'nv2', 'stocky slate-grey creature, huge', expect.objectContaining(stageDesign), undefined);
    // Chaque stade écrit lui-même ses colonnes (renderAndStoreStageImage) : aucun update groupé ici.
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('un stade en échec ou qui throw n’empêche pas les autres (#194)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    (renderAndStoreStageImage as unknown as Mock).mockImplementation(async (_c: unknown, _id: string, stage: string) => {
      if (stage === 'base') return { ok: false, reason: 'generation' };
      if (stage === 'nv1') throw new Error('réseau');
      return { ok: true };
    });
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });

    await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});
    await expect(runDeferredAfterTask()).resolves.toBeUndefined();

    expect(renderAndStoreStageImage).toHaveBeenCalledTimes(3);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('base'));
    expect(error).toHaveBeenCalledWith(expect.stringContaining('nv1'), expect.any(Error));
    warn.mockRestore();
    error.mockRestore();
  });

  it('un stade sans prompt n’est pas généré', async () => {
    (generateCard as unknown as Mock).mockResolvedValue({
      ...GENERATED,
      card: { ...GENERATED.card, creature_identity: '', image_prompt_nv1: '' },
    });
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });

    await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});
    await runDeferredAfterTask();

    const stages = (renderAndStoreStageImage as unknown as Mock).mock.calls.map(c => c[2]);
    expect(stages).not.toContain('nv1');
  });

  it('génération d’images throw → PAS de rollback (delete)', async () => {
    (renderAndStoreStageImage as unknown as Mock).mockRejectedValue(new Error('tous providers down'));
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });

    const res = await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});
    await runDeferredAfterTask();

    expect(res).toEqual({ cardId: 'card-1', status: 'HAND' });
    expect(client._builder.delete).not.toHaveBeenCalled();
  });

  it('U-142-31 : insère les 3 colonnes de prompt préfixées par creature_identity', async () => {
    (generateCard as unknown as Mock).mockResolvedValue({
      ...GENERATED,
      card: {
        ...GENERATED.card,
        creature_identity: 'stocky slate-grey creature',
        image_prompt_base: 'small and round',
        image_prompt_nv1: 'towering, cracked plates glowing',
      },
    });
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });

    await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(client._builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        image_prompt_base: 'stocky slate-grey creature, small and round',
        image_prompt_nv1: 'stocky slate-grey creature, towering, cracked plates glowing',
        image_prompt_nv2: 'stocky slate-grey creature, huge',
      })
    );
  });

  it("U-142-31b : ne passe jamais creature_identity à l'insert (colonne inexistante)", async () => {
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });

    await createCardRecord(client as unknown as Parameters<typeof createCardRecord>[0], 'user-1', 'Etagère', 'Bricolage', 'FIRE', {});

    const inserted = client._builder.insert.mock.calls[0][0] as Record<string, unknown>;
    expect(inserted).not.toHaveProperty('creature_identity');
  });
});

describe('fuseCreatureIdentity', () => {
  it('U-142-28 : préfixe le prompt de stade par l’identité', () => {
    expect(fuseCreatureIdentity('stocky slate-grey creature with amber plates', 'towering, cracked plates glowing'))
      .toBe('stocky slate-grey creature with amber plates, towering, cracked plates glowing');
  });

  it('U-142-29 : retourne null si le stade est absent (règle d’omission #89)', () => {
    expect(fuseCreatureIdentity('stocky slate-grey creature', null)).toBeNull();
    expect(fuseCreatureIdentity('stocky slate-grey creature', undefined)).toBeNull();
    expect(fuseCreatureIdentity('stocky slate-grey creature', '')).toBeNull();
  });

  it('U-142-30 : ne double jamais la ponctuation de jointure', () => {
    expect(fuseCreatureIdentity('a creature,', ', towering')).toBe('a creature, towering');
  });
});

describe('replaceCardContent — régénération sans delete/insert de carte (D5, issue #156)', () => {
  type Client = Parameters<typeof replaceCardContent>[0];
  const OLD_QUESTS = { data: [{ id: 'old-q1' }], error: null };
  const OLD_MATERIALS = { data: [{ id: 'old-m1' }], error: null };
  const NEW_QUESTS = { data: [{ id: 'new-q1', sequence_order: 1 }], error: null };
  const NEW_MATERIALS = { data: [{ id: 'new-m1' }], error: null };

  it('LLM en échec → { error, step: "llm" }, aucune requête DB', async () => {
    (generateCard as unknown as Mock).mockRejectedValue(new Error('quota'));
    const client = makeSupabase();

    const res = await replaceCardContent(client as unknown as Client, 'card-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(res).toMatchObject({ step: 'llm' });
    expect(client.from).not.toHaveBeenCalled();
  });

  it('succès : nouveau contenu écrit sur la MÊME carte (statut intact), ancien contenu supprimé ensuite', async () => {
    const client = makeSupabase({
      responses: [
        OLD_QUESTS,
        OLD_MATERIALS,
        NEW_QUESTS,
        NEW_MATERIALS,
        { error: null, count: 1 }, // update cards
        { error: null }, // delete anciennes quêtes
        { error: null }, // delete ancien matériel
      ],
    });

    const res = await replaceCardContent(client as unknown as Client, 'card-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(res).toEqual({ cardId: 'card-1' });
    const cardUpdate = client._builder.update.mock.calls[0][0] as Record<string, unknown>;
    expect(cardUpdate).toMatchObject({
      name_base: 'Titan',
      type: 'FIRE',
      category: 'Bricolage',
      image_prompt_base: 'stocky slate-grey creature, img',
      image_url_base: null,
      image_url_nv1: null,
      image_url_nv2: null,
      // Un ancien détourage ne doit jamais survivre à une régénération complète (#188).
      cutout_url_base: null,
      cutout_url_nv1: null,
      cutout_url_nv2: null,
    });
    expect(cardUpdate).not.toHaveProperty('status');
    expect(cardUpdate).not.toHaveProperty('creature_identity');
    expect(client._builder.insert).toHaveBeenCalledWith([
      { sequence_order: 1, title: 'Q', instruction_details: 'D', card_id: 'card-1' },
    ]);
    expect(client._builder.in).toHaveBeenCalledWith('id', ['old-q1']);
    expect(client._builder.in).toHaveBeenCalledWith('id', ['old-m1']);
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('images différées de la régénération : le type de la carte est transmis (#188)', async () => {
    const client = makeSupabase({
      responses: [
        OLD_QUESTS,
        OLD_MATERIALS,
        NEW_QUESTS,
        NEW_MATERIALS,
        { error: null, count: 1 },
        { error: null },
        { error: null },
      ],
    });

    await replaceCardContent(client as unknown as Client, 'card-1', 'Etagère', 'Bricolage', 'PLANT', {});
    await runDeferredAfterTask();

    expect(renderAndStoreStageImage).toHaveBeenCalledTimes(3);
    for (const stage of ['base', 'nv1', 'nv2']) {
      expect(renderAndStoreStageImage).toHaveBeenCalledWith(
        client,
        'card-1',
        stage,
        expect.any(String),
        expect.objectContaining({ type: 'PLANT' }),
        undefined
      );
    }
  });

  it('insert des nouvelles quêtes en échec → erreur, carte et ancien contenu intacts', async () => {
    const client = makeSupabase({ responses: [OLD_QUESTS, OLD_MATERIALS, { data: null, error: { message: 'x' } }] });

    const res = await replaceCardContent(client as unknown as Client, 'card-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(res).toMatchObject({ step: 'quests' });
    expect(client._builder.update).not.toHaveBeenCalled();
    expect(client._builder.delete).not.toHaveBeenCalled();
  });

  it('insert du matériel en échec → nouvelles quêtes compensées, carte non modifiée', async () => {
    const client = makeSupabase({
      responses: [OLD_QUESTS, OLD_MATERIALS, NEW_QUESTS, { data: null, error: { message: 'x' } }, { error: null }],
    });

    const res = await replaceCardContent(client as unknown as Client, 'card-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(res).toMatchObject({ step: 'materials' });
    expect(client._builder.update).not.toHaveBeenCalled();
    expect(client._builder.in).toHaveBeenCalledWith('id', ['new-q1']);
    expect(client._builder.in).not.toHaveBeenCalledWith('id', ['old-q1']);
  });

  it('update de la carte sans ligne modifiée → nouveau contenu compensé, ancien conservé', async () => {
    const client = makeSupabase({
      responses: [OLD_QUESTS, OLD_MATERIALS, NEW_QUESTS, NEW_MATERIALS, { error: null, count: 0 }, { error: null }, { error: null }],
    });

    const res = await replaceCardContent(client as unknown as Client, 'card-1', 'Etagère', 'Bricolage', 'FIRE', {});

    expect(res).toMatchObject({ step: 'card' });
    expect(client._builder.in).toHaveBeenCalledWith('id', ['new-q1']);
    expect(client._builder.in).toHaveBeenCalledWith('id', ['new-m1']);
    expect(client._builder.in).not.toHaveBeenCalledWith('id', ['old-q1']);
    expect(after).not.toHaveBeenCalled();
  });
});
