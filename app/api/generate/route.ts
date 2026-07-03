// app/api/generate/route.ts
import { NextRequest, NextResponse } from 'next/server';
import {
  generateCard,
  isValidRarity,
  isValidDurationHours,
  COMMENT_MAX_LENGTH,
  type GenerateOptions,
} from '@/lib/gemini';
import { createClient } from '@/lib/supabase/server';
import { requireUserId } from '@/lib/scope';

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

  // NOW generate the card (after auth check passes)
  let generated;
  try {
    generated = await generateCard(title.trim(), category.trim(), opts);
  } catch (err) {
    console.error('[generate] LLM error:', err);
    return NextResponse.json(
      { error: 'Génération échouée après 2 tentatives. Réessaie dans quelques secondes.' },
      { status: 503 }
    );
  }

  const { data: card, error: cardError } = await supabase
    .from('cards')
    .insert({ ...generated.card, status: 'DECK', user_id: userId })
    .select()
    .single();

  if (cardError || !card) {
    console.error('[generate] card insert error:', cardError);
    return NextResponse.json({ error: 'Erreur base de données (carte)' }, { status: 500 });
  }

  const { error: questsError } = await supabase
    .from('quests')
    .insert(generated.quests.map(q => ({ ...q, card_id: card.id })));

  if (questsError) {
    console.error('[generate] quests insert error:', questsError);
    await supabase.from('cards').delete().eq('id', card.id);
    return NextResponse.json({ error: 'Erreur base de données (quêtes)' }, { status: 500 });
  }

  const { error: materialsError } = await supabase
    .from('materials')
    .insert(generated.materials.map(m => ({ ...m, card_id: card.id })));

  if (materialsError) {
    console.error('[generate] materials insert error:', materialsError);
    await supabase.from('cards').delete().eq('id', card.id);
    return NextResponse.json({ error: 'Erreur base de données (matériaux)' }, { status: 500 });
  }

  return NextResponse.json({ cardId: card.id }, { status: 201 });
}
