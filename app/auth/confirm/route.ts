import { type NextRequest, NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token_hash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const nextParam = searchParams.get('next') ?? '/exposition';
  // Anti open-redirect : n'accepter qu'un chemin relatif même origine.
  // Rejette les URLs absolues et le préfixe `//` (protocol-relative).
  const next =
    nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/exposition';

  if (token_hash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (!error) {
      return NextResponse.redirect(new URL(next, request.url));
    }
    console.error('[auth/confirm] verifyOtp', error);
  }
  return NextResponse.redirect(new URL('/login', request.url));
}
