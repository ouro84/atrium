// app/api/generate/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { isValidDurationHours, COMMENT_MAX_LENGTH, type GenerateOptions } from '@/lib/llm-card';
import { isValidRarity } from '@/lib/rarity';
import { SMOKE_TEST_CASCADE } from '@/lib/llm';
import { createClient } from '@/lib/supabase/server';
import { requireUserId } from '@/lib/scope';
import { createCardRecord } from '@/lib/card-creation';
import { createMockCardRecord } from '@/lib/mock-generate';
import { isValidCreatureFamily, isValidCreatureRegister } from '@/lib/creature-design';
import type { CardType } from '@/types';

// Les échéances de 270 s (LLM) et 290 s (images) supposent ce plafond de 300 s (issue #150).
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const body = await req.json() as {
    title?: string;
    category?: string;
    rarity?: unknown;
    durationHours?: unknown;
    comment?: unknown;
    creatureFamily?: unknown;
    creatureRegister?: unknown;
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

  // Issue #142 : surcharge des deux axes de design. Même contrat que la
  // rareté (#20) — valeur hors domaine rejetée ici pour ne pas gaspiller un
  // appel LLM, champ vide traité comme « laisser le tirage décider ».
  if (body.creatureFamily != null && body.creatureFamily !== '') {
    if (!isValidCreatureFamily(body.creatureFamily)) {
      return NextResponse.json({ error: 'Famille de créature invalide' }, { status: 400 });
    }
    opts.creatureFamily = body.creatureFamily;
  }

  if (body.creatureRegister != null && body.creatureRegister !== '') {
    if (!isValidCreatureRegister(body.creatureRegister)) {
      return NextResponse.json({ error: 'Registre de créature invalide' }, { status: 400 });
    }
    opts.creatureRegister = body.creatureRegister;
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

  // Résout catégorie → élément AVANT tout appel LLM (RG-04c, issue #35).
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

  // Mode mock dev (jamais actif en build de prod, cf. NODE_ENV) : ignore
  // entièrement LLM/image-gen et duplique un fixture (scripts/dev-mock)
  // pour rejouer le reveal gratuitement quand le quota LLM/image est épuisé.
  // Respecte le type (catégorie choisie) et la rareté forcée si fournis.
  if (process.env.GENERATE_MOCK_MODE === 'true' && process.env.NODE_ENV !== 'production') {
    const mockResult = await createMockCardRecord(supabase, userId, category.trim(), element, opts.rarity ?? undefined);
    if ('error' in mockResult) {
      return NextResponse.json({ error: mockResult.error }, { status: 500 });
    }
    return NextResponse.json({ cardId: mockResult.cardId, status: mockResult.status }, { status: 201 });
  }

  // Smoke test prod (issue #58) : force SMOKE_TEST_CASCADE pour CETTE requête.
  const smokeToken = process.env.SMOKE_TEST_TOKEN;
  const isSmokeTest = !!smokeToken && req.headers.get('x-smoke-test-token') === smokeToken;

  const result = await createCardRecord(
    supabase,
    userId,
    title.trim(),
    category.trim(),
    element,
    opts,
    isSmokeTest ? { models: [...SMOKE_TEST_CASCADE], startedAt } : { startedAt }
  );

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.step === 'llm' ? 503 : 500 });
  }

  return NextResponse.json({ cardId: result.cardId, status: result.status }, { status: 201 });
}
