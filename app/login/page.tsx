'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Logo } from '@/components/ui/Logo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    const form = e.currentTarget;
    const email = (form.elements.namedItem('email') as HTMLInputElement).value.trim();
    const password = (form.elements.namedItem('password') as HTMLInputElement).value;

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      setError('Identifiants invalides.');
      return;
    }
    router.push('/exposition');
    router.refresh();
  }

  async function handleForgot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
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
    setNotice('Si un compte existe, un email de réinitialisation a été envoyé.');
  }

  return (
    <div className="mx-auto max-w-sm px-6 py-16">
      <Logo size={32} className="mb-3 text-primary" />
      <h1 className="font-display mb-2 text-2xl font-semibold text-ink">
        Atrium
      </h1>
      <p className="mb-8 text-sm text-muted">
        {forgot ? 'Réinitialise ton mot de passe.' : 'Connecte-toi pour accéder à tes cartes.'}
      </p>

      <form onSubmit={forgot ? handleForgot : handleLogin} className="flex flex-col gap-5">
        <Field label="Email" id="email">
          {control => (
            <Input {...control} name="email" type="email" required autoComplete="email" disabled={loading} />
          )}
        </Field>

        {!forgot && (
          <Field label="Mot de passe" id="password">
            {control => (
              <Input
                {...control}
                name="password"
                type="password"
                required
                autoComplete="current-password"
                disabled={loading}
              />
            )}
          </Field>
        )}

        {error && (
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-md bg-surface px-3 py-2 text-sm text-muted">
            {notice}
          </p>
        )}

        <Button type="submit" disabled={loading}>
          {loading ? 'Patiente…' : forgot ? 'Envoyer le lien' : 'Se connecter'}
        </Button>

        <Button
          variant="quiet"
          className="underline"
          onClick={() => {
            setForgot((v) => !v);
            setError(null);
            setNotice(null);
          }}
        >
          {forgot ? '← Retour à la connexion' : 'Mot de passe oublié ?'}
        </Button>
      </form>
    </div>
  );
}
