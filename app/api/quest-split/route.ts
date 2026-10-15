// app/api/quest-split/route.ts
// Proposition de découpage IA (RG-24, issue #162) : Route Handler et non Server
// Action, pour ne pas bloquer la file des actions du client pendant 90 s et
// pouvoir être annulée côté client. N'écrit rien.
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/auth-user';
import { proposeQuestSplit } from '@/lib/quest-split-proposal';

// Budget LLM de 90 s + lectures, sous le plafond Vercel de 300 s.
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  const startedAt = Date.now();

  let body: unknown;
  try {
    body = await req.json();
  } catch (err) {
    console.error('[api/quest-split] corps illisible:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'questId et cardId sont requis' }, { status: 400 });
  }
  const { questId, cardId } = (body ?? {}) as { questId?: unknown; cardId?: unknown };
  if (
    typeof questId !== 'string' || !questId.trim() ||
    typeof cardId !== 'string' || !cardId.trim()
  ) {
    return NextResponse.json({ error: 'questId et cardId sont requis' }, { status: 400 });
  }

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: 401 });

  const result = await proposeQuestSplit(supabase, questId, cardId, startedAt);
  if ('steps' in result) return NextResponse.json({ steps: result.steps });
  return NextResponse.json({ error: result.error }, { status: 422 });
}
