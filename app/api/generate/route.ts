// app/api/generate/route.ts
import { NextRequest, NextResponse, after } from 'next/server';
import {
  generateCard,
  isValidRarity,
  isValidDurationHours,
  COMMENT_MAX_LENGTH,
  SMOKE_TEST_MODEL,
  type GenerateOptions,
} from '@/lib/gemini';
import { createClient } from '@/lib/supabase/server';
import { requireUserId } from '@/lib/scope';
import { generateAndStoreCardImages } from '@/lib/image-storage';
import type { CardType } from '@/types';

export async function POST(req: NextRequest) {
  const body = await req.json() as {
    title?: string;
    category?: string;
    rarity?: unknown;
    durationHours?: unknown;
    comment?: unknown;
  };
  const { title, category } = body;

  if (!title?.trim() || !category?.trim()) {
    return NextResponse.json({ error: 'title et category sont requis' }, { status: 400 });
  }

  // Champs avancés optionnels (issue #20). Validés ici (400) AVANT tout appel LLM.
  const opts: GenerateOptions = {};

  if (body.rarity != null && body.rarity !== '') {
    if (!isValidRarity(body.rarity)) {
      return NextResponse.json({ error: 'Rareté invalide' }, { status: 400 });
    }
    opts.rarity = body.rarity;
  }

  if (body.durationHours != null && body.durationHours !== '') {
    const n = typeof body.durationHours === 'number' ? body.durationHours : Number(body.durationHours);
    if (!isValidDurationHours(n)) {
      return NextResponse.json({ error: 'Durée invalide (doit être un nombre > 0)' }, { status: 400 });
    }
    opts.durationHours = n;
  }

  if (body.comment != null && body.comment !== '') {
    if (typeof body.comment !== 'string' || body.comment.trim().length > COMMENT_MAX_LENGTH) {
      return NextResponse.json(
        { error: `Commentaire invalide (max ${COMMENT_MAX_LENGTH} caractères)` },
        { status: 400 }
      );
    }
    const trimmed = body.comment.trim();
    if (trimmed) opts.comment = trimmed;
  }

  // AUTH CHECK FIRST - before any LLM work
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  let userId: string;
  try {
    userId = requireUserId(user);
  } catch {
    return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
  }

  // Résout catégorie → élément AVANT tout appel LLM (RG-04c, issue #35) :
  // le type n'est plus une décision LLM, il est figé par le référentiel.
  const { data: categoryRow, error: categoryError } = await supabase
    .from('categories')
    .select('element')
    .eq('name', category.trim())
    .eq('is_active', true)
    .maybeSingle();

  if (categoryError) {
    console.error('[generate] category lookup error:', categoryError);
    return NextResponse.json({ error: 'Erreur base de données (catégorie)' }, { status: 500 });
  }
  if (!categoryRow) {
    return NextResponse.json({ error: 'Catégorie invalide' }, { status: 400 });
  }
  const element = (categoryRow as { element: CardType }).element;

  // Smoke test prod (issue #58) : header + token secret partagé (GH Actions + Vercel)
  // → force SMOKE_TEST_MODEL (gros quota) pour CETTE requête, sans toucher à la
  // cascade par défaut des vrais users. Fail-closed : sans SMOKE_TEST_TOKEN
  // configuré côté serveur, le header est ignoré quoi qu'il contienne.
  const smokeToken = process.env.SMOKE_TEST_TOKEN;
  const isSmokeTest = !!smokeToken && req.headers.get('x-smoke-test-token') === smokeToken;

  // NOW generate the card (after auth + category checks pass)
  let generated;
  try {
    generated = isSmokeTest
      ? await generateCard(title.trim(), category.trim(), opts, [SMOKE_TEST_MODEL])
      : await generateCard(title.trim(), category.trim(), opts);
  } catch (err) {
    console.error('[generate] LLM error:', err);
    return NextResponse.json(
      { error: 'Génération échouée après 2 tentatives. Réessaie dans quelques secondes.' },
      { status: 503 }
    );
  }

  // RG-01/RG-02 (issue #104) : la carte s'expose directement si une place HAND
  // est libre, sinon elle part en DECK (comportement historique). Même requête
  // de comptage que pickCard (lib/actions.ts) — RLS scope déjà sur auth.uid().
  const { count: handCount } = await supabase
    .from('cards')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'HAND');
  const initialStatus: 'HAND' | 'DECK' = (handCount ?? 0) < 5 ? 'HAND' : 'DECK';

  const { data: card, error: cardError } = await supabase
    .from('cards')
    .insert({ ...generated.card, type: element, status: initialStatus, user_id: userId })
    .select()
    .single();

  if (cardError || !card) {
    console.error('[generate] card insert error:', cardError);
    return NextResponse.json({ error: 'Erreur base de données (carte)' }, { status: 500 });
  }

  const questsToInsert = generated.quests.map(q => ({
    sequence_order: q.sequence_order,
    title: q.title,
    instruction_details: q.instruction_details,
    card_id: card.id,
  }));

  const { data: insertedQuests, error: questsError } = await supabase
    .from('quests')
    .insert(questsToInsert)
    .select();

  if (questsError || !insertedQuests) {
    console.error('[generate] quests insert error:', questsError);
    await supabase.from('cards').delete().eq('id', card.id);
    return NextResponse.json({ error: 'Erreur base de données (quêtes)' }, { status: 500 });
  }

  const stepsToInsert = generated.quests.flatMap(q => {
    const insertedQuest = insertedQuests.find(iq => iq.sequence_order === q.sequence_order);
    if (!insertedQuest || !q.steps?.length) return [];
    return q.steps.map(s => ({ ...s, quest_id: insertedQuest.id }));
  });

  if (stepsToInsert.length > 0) {
    const { error: stepsError } = await supabase.from('quest_steps').insert(stepsToInsert);

    if (stepsError) {
      console.error('[generate] quest_steps insert error:', stepsError);
      await supabase.from('cards').delete().eq('id', card.id);
      return NextResponse.json({ error: 'Erreur base de données (sous-étapes)' }, { status: 500 });
    }
  }

  const { error: materialsError } = await supabase
    .from('materials')
    .insert(generated.materials.map(m => ({ ...m, card_id: card.id })));

  if (materialsError) {
    console.error('[generate] materials insert error:', materialsError);
    await supabase.from('cards').delete().eq('id', card.id);
    return NextResponse.json({ error: 'Erreur base de données (matériaux)' }, { status: 500 });
  }

  // Génération d'images best-effort (issue #25) : DIFFÉRÉE via after() (issue #94)
  // — exécutée après l'envoi de la réponse, jamais avant. Sur la route synchrone
  // précédente, la cascade LLM + les 3 stades d'images pouvaient dépasser le
  // timeout de 300s de la fonction Vercel (504 brut, quota gaspillé). Un échec
  // ici ne doit JAMAIS déclencher le rollback `delete cards` (réservé aux échecs
  // de données texte, déjà tous répondus à ce stade).
  after(async () => {
    try {
      const imageUpdates = await generateAndStoreCardImages(supabase, card.id, {
        base: generated.card.image_prompt_base,
        nv1: generated.card.image_prompt_nv1 ?? null,
        nv2: generated.card.image_prompt_nv2 ?? null,
      });
      if (Object.keys(imageUpdates).length > 0) {
        const { error: imageUpdateError } = await supabase.from('cards').update(imageUpdates).eq('id', card.id);
        if (imageUpdateError) {
          console.error('[generate] image url update error:', imageUpdateError);
        }
      }
    } catch (err) {
      console.error('[generate] image generation error (best-effort, carte conservée):', err);
    }
  });

  return NextResponse.json({ cardId: card.id, status: initialStatus }, { status: 201 });
}
