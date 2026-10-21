'use client';

// components/salle/entree/LoginBillet.tsx
// Billet de connexion de l'Entrée (Cabinet des feuilles, PR 4, issue #197). La logique Supabase,
// les textes et les états de l'ancienne page sont repris à l'identique ; ce qui change : trois
// vues sur le billet (connexion, duplicata demandé, lien envoyé), un talon qui se composte
// pendant la connexion, une seule alerte reliée aux champs, et le focus sur le titre à chaque
// changement de vue.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Billet } from './Billet';
import type { BilletKind } from './billet-stub';
import { BackArrow, BilletAlert, BilletLede, BilletTitle } from './BilletParts';

type View = 'login' | 'forgot' | 'sent';

const ERROR_ID = 'login-error';

function billetKind(view: View, loading: boolean): BilletKind {
  if (view === 'login') return loading ? 'login-loading' : 'login';
  return view;
}

export function LoginBillet() {
  const router = useRouter();
  const [view, setView] = useState<View>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const shownView = useRef<View>(view);

  // La vue change : le bouton qui avait le focus disparaît, le focus passe au titre du nouveau billet.
  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    titleRef.current?.focus();
  }, [view]);

  function goTo(next: View) {
    setError(null);
    setView(next);
  }

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const form = e.currentTarget;
    const email = (form.elements.namedItem('email') as HTMLInputElement).value.trim();
    const password = (form.elements.namedItem('password') as HTMLInputElement).value;

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setLoading(false);
      setError('Identifiants invalides.');
      return;
    }
    // Succès : `loading` reste vrai, le talon reste composté jusqu'à la navigation.
    router.push('/exposition');
    router.refresh();
  }

  async function handleForgot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const form = e.currentTarget;
    const email = (form.elements.namedItem('email') as HTMLInputElement).value.trim();

    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/confirm?next=/reset-password`,
    });
    setLoading(false);
    if (error) {
      setError("Impossible d'envoyer l'email de réinitialisation.");
      return;
    }
    setView('sent');
  }

  const invalid = error ? ({ 'aria-invalid': true, 'aria-describedby': ERROR_ID } as const) : undefined;

  return (
    <Billet kind={billetKind(view, loading)}>
      {view === 'sent' ? (
        <div className="flex flex-col gap-3.5">
          <BilletTitle ref={titleRef}>Lien envoyé</BilletTitle>
          <p role="status" className="flex items-start gap-2.5 text-ink">
            <svg
              aria-hidden="true"
              focusable="false"
              viewBox="0 0 24 24"
              width="22"
              height="22"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
              className="mt-0.5 shrink-0 text-primary"
            >
              <rect x="3.5" y="5.5" width="17" height="13" rx="1" />
              <path d="M4 6.5l8 6 8-6" />
            </svg>
            <span>
              Si un compte existe, un email de réinitialisation a été envoyé. Pense à regarder dans les indésirables.
            </span>
          </p>
          <Button variant="secondary" fullWidth onClick={() => goTo('login')}>
            <BackArrow />
            Retour à la connexion
          </Button>
        </div>
      ) : (
        <form onSubmit={view === 'forgot' ? handleForgot : handleLogin} className="flex flex-col gap-3.5">
          <BilletTitle ref={titleRef}>{view === 'forgot' ? 'Retrouver l’accès' : 'Se connecter'}</BilletTitle>
          {view === 'forgot' && (
            <BilletLede>Indique ton email : un lien pour choisir un nouveau mot de passe t’y attendra.</BilletLede>
          )}

          <Field label="Email" id="email">
            {control => (
              <Input {...control} {...invalid} name="email" type="email" required autoComplete="email" disabled={loading} />
            )}
          </Field>

          {view === 'login' && (
            <Field label="Mot de passe" id="password">
              {control => (
                <Input
                  {...control}
                  {...invalid}
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  disabled={loading}
                />
              )}
            </Field>
          )}

          {error && <BilletAlert id={ERROR_ID}>{error}</BilletAlert>}

          <Button type="submit" fullWidth disabled={loading} aria-busy={loading}>
            {loading ? 'Patiente…' : view === 'forgot' ? 'Envoyer le lien' : 'Se connecter'}
          </Button>

          <div className="-mt-1 flex justify-center">
            <Button
              variant="quiet"
              className="underline"
              disabled={loading}
              onClick={() => goTo(view === 'forgot' ? 'login' : 'forgot')}
            >
              {view === 'forgot' ? (
                <>
                  <BackArrow />
                  Retour à la connexion
                </>
              ) : (
                'Mot de passe oublié ?'
              )}
            </Button>
          </div>
        </form>
      )}
    </Billet>
  );
}
