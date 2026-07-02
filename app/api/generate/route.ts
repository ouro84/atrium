// app/api/generate/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { generateCard } from '@/lib/gemini';
import { createClient } from '@/lib/supabase/server';
import { requireUserId } from '@/lib/scope';

export async function POST(req: NextRequest) {
  const body = await req.json() as { title?: string; category?: string };
  const { title, category } = body;

  if (!title?.trim() || !category?.trim()) {
    return NextResponse.json({ error: 'title et category sont requis' }, { status: 400 });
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
    generated = await generateCard(title.trim(), category.trim());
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
