'use client';

// components/salle/entree/ResetBillet.tsx
// Billet de réinitialisation du mot de passe (Cabinet des feuilles, PR 4, issue #197). Contrat de
// l'ancienne page repris : UN champ (« Mot de passe », 8 caractères minimum), updateUser,
// message d'expiration, redirection vers /exposition. Ajouts : titre sur le billet « duplicata »,
// aide du champ, lien de retour à la connexion, alerte reliée au champ.

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Billet } from './Billet';
import { BackArrow, BilletAlert, BilletTitle } from './BilletParts';

const ERROR_ID = 'reset-error';

export function ResetBillet() {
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
    if (error) {
      setLoading(false);
      setError('Impossible de mettre à jour le mot de passe. Le lien a peut-être expiré.');
      return;
    }
    // Succès : `loading` reste vrai jusqu'à la navigation.
    router.push('/exposition');
    router.refresh();
  }

  return (
    <Billet kind="reset">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <BilletTitle>Nouveau mot de passe</BilletTitle>
        <Field label="Mot de passe" id="password" hint="8 caractères minimum.">
          {control => (
            <Input
              {...control}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${control['aria-describedby']} ${ERROR_ID}` : control['aria-describedby']}
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              disabled={loading}
            />
          )}
        </Field>
        {error && <BilletAlert id={ERROR_ID}>{error}</BilletAlert>}
        <Button type="submit" fullWidth disabled={loading} aria-busy={loading}>
          {loading ? 'Enregistrement…' : 'Définir le mot de passe'}
        </Button>
        <div className="-mt-1 flex justify-center">
          <Link href="/login" className={buttonClasses({ variant: 'quiet', className: 'underline' })}>
            <BackArrow />
            Retour à la connexion
          </Link>
        </div>
      </form>
    </Billet>
  );
}
