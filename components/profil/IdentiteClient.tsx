// components/profil/IdentiteClient.tsx
'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { getInitials, AVATAR_CLASSES } from '@/lib/profile';
import { updateProfile, updatePassword } from '@/lib/profile-actions';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { ChevronDownIcon } from './profil-icons';
import { useIsDesktop } from './useIsDesktop';

type IdentiteClientProps = {
  email: string;
  createdAt: string;
  firstName: string;
  lastName: string;
};

export function IdentiteClient({ email, createdAt, firstName, lastName }: IdentiteClientProps) {
  const [profileError, setProfileError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // Mot de passe : replié sur téléphone, ouvert d'emblée sur bureau (colonne de droite) ; dès que
  // l'utilisateur ouvre ou ferme, son choix prime sur la requête média.
  const isDesktop = useIsDesktop();
  const [userOpen, setUserOpen] = useState<boolean | null>(null);
  const open = userOpen ?? isDesktop;

  const initials = getInitials(firstName, lastName, email);
  const memberSince = new Date(createdAt).toLocaleDateString('fr-FR', {
    year: 'numeric',
    month: 'long',
  });

  function handleProfileSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProfileError(null);
    const form = e.currentTarget;
    const first = (form.elements.namedItem('firstName') as HTMLInputElement).value.trim();
    const last = (form.elements.namedItem('lastName') as HTMLInputElement).value.trim();

    startTransition(async () => {
      const result = await updateProfile(first, last);
      if (result.error) setProfileError(result.error);
    });
  }

  function handlePasswordSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPasswordError(null);
    const form = e.currentTarget;
    const password = (form.elements.namedItem('password') as HTMLInputElement).value;
    const confirmation = (form.elements.namedItem('confirmation') as HTMLInputElement).value;

    startTransition(async () => {
      const result = await updatePassword(password, confirmation);
      if (result.error) {
        setPasswordError(result.error);
        return;
      }
      form.reset();
    });
  }

  return (
    <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:items-start md:gap-9">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex items-center gap-4">
          <span
            className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full font-display text-lg font-semibold ${AVATAR_CLASSES}`}
          >
            {initials}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="min-w-0 text-sm text-ink [overflow-wrap:anywhere]">{email}</p>
            <p className="text-xs text-muted">Membre depuis {memberSince}</p>
          </div>
        </div>

        <form onSubmit={handleProfileSubmit} className="flex flex-col gap-4">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Prénom" id="firstName">
              {control => <Input {...control} name="firstName" defaultValue={firstName} disabled={isPending} />}
            </Field>
            <Field label="Nom" id="lastName">
              {control => <Input {...control} name="lastName" defaultValue={lastName} disabled={isPending} />}
            </Field>
          </div>
          {profileError && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger [overflow-wrap:anywhere]">
              {profileError}
            </p>
          )}
          <Button type="submit" disabled={isPending} className="w-fit">
            Enregistrer
          </Button>
        </form>
      </div>

      <details
        open={open}
        onToggle={e => {
          // Seul un écart avec l'état rendu est un geste de l'utilisateur : l'ouverture posée par React
          // (requête média) déclenche aussi `toggle` et ne doit pas figer le choix.
          const next = e.currentTarget.open;
          if (next !== open) setUserOpen(next);
        }}
        className="group min-w-0 md:border-l md:border-mat-rule md:pl-7"
      >
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
          <ChevronDownIcon className="transition-[rotate] duration-200 group-open:rotate-180 motion-reduce:transition-none" />
          Changer le mot de passe
        </summary>
        <form onSubmit={handlePasswordSubmit} className="mt-2 flex flex-col gap-4">
          <div className="grid gap-3">
            <Field label="Nouveau mot de passe" id="password">
              {control => (
                <Input {...control} name="password" type="password" autoComplete="new-password" disabled={isPending} />
              )}
            </Field>
            <Field label="Confirmer le mot de passe" id="confirmation">
              {control => (
                <Input {...control} name="confirmation" type="password" autoComplete="new-password" disabled={isPending} />
              )}
            </Field>
          </div>
          {passwordError && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger [overflow-wrap:anywhere]">
              {passwordError}
            </p>
          )}
          <Button type="submit" variant="secondary" disabled={isPending} className="w-fit">
            Mettre à jour le mot de passe
          </Button>
        </form>
      </details>
    </div>
  );
}
