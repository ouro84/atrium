'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const password = (e.currentTarget.elements.namedItem('password') as HTMLInputElement).value;

    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      setError('Impossible de mettre à jour le mot de passe. Le lien a peut-être expiré.');
      return;
    }
    router.push('/exposition');
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-sm px-6 py-16">
      <h1 className="font-display mb-8 text-2xl font-semibold text-ink">
        Nouveau mot de passe
      </h1>
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <Field label="Mot de passe" id="password">
          {control => (
            <Input
              {...control}
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              disabled={loading}
            />
          )}
        </Field>
        {error && (
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" disabled={loading}>
          {loading ? 'Enregistrement…' : 'Définir le mot de passe'}
        </Button>
      </form>
    </div>
  );
}
