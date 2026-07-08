'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Logo } from '@/components/ui/Logo';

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
      <h1 className="font-display mb-2 text-2xl font-semibold tracking-tight text-ink">
        Atrium
      </h1>
      <p className="mb-8 text-sm text-muted">
        {forgot ? 'Réinitialise ton mot de passe.' : 'Connecte-toi pour accéder à tes cartes.'}
      </p>

      <form onSubmit={forgot ? handleForgot : handleLogin} className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            disabled={loading}
            className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
          />
        </div>

        {!forgot && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
              Mot de passe
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              disabled={loading}
              className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
            />
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-red-600">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-md bg-surface px-3 py-2 text-sm text-muted">
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? 'Patiente…' : forgot ? 'Envoyer le lien' : 'Se connecter'}
        </button>

        <button
          type="button"
          onClick={() => {
            setForgot((v) => !v);
            setError(null);
            setNotice(null);
          }}
          className="text-xs text-muted underline hover:text-ink"
        >
          {forgot ? '← Retour à la connexion' : 'Mot de passe oublié ?'}
        </button>
      </form>
    </div>
  );
}
