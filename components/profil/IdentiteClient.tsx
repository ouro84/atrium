// components/profil/IdentiteClient.tsx
'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { getInitials, getAvatarColor } from '@/lib/profile';
import { updateProfile, updatePassword } from '@/lib/profile-actions';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';

type IdentiteClientProps = {
  email: string;
  createdAt: string;
  firstName: string;
  lastName: string;
  archivedCount: number;
  activeCategoriesCount: number;
};

export function IdentiteClient({
  email,
  createdAt,
  firstName,
  lastName,
  archivedCount,
  activeCategoriesCount,
}: IdentiteClientProps) {
  const [profileError, setProfileError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const initials = getInitials(firstName, lastName, email);
  const avatarColor = getAvatarColor(email);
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
    <div className="flex flex-col gap-8">
      <div className="flex items-center gap-4">
        <span
          className={`flex h-16 w-16 items-center justify-center rounded-full font-display text-lg font-semibold ${avatarColor}`}
        >
          {initials}
        </span>
        <div className="flex flex-col gap-0.5">
          <p className="text-sm text-ink">{email}</p>
          <p className="text-xs text-muted">Membre depuis {memberSince}</p>
        </div>
      </div>

      <div className="flex gap-6 text-sm">
        <p className="text-muted">
          <span className="font-display font-semibold text-ink">{archivedCount}</span> cartes au Panthéon
        </p>
        <p className="text-muted">
          <span className="font-display font-semibold text-ink">{activeCategoriesCount}</span> catégories actives
        </p>
      </div>

      <form onSubmit={handleProfileSubmit} className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <Field label="Prénom" id="firstName">
            {control => <Input {...control} name="firstName" defaultValue={firstName} disabled={isPending} />}
          </Field>
          <Field label="Nom" id="lastName">
            {control => <Input {...control} name="lastName" defaultValue={lastName} disabled={isPending} />}
          </Field>
        </div>
        {profileError && (
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
            {profileError}
          </p>
        )}
        <Button type="submit" disabled={isPending} className="w-fit">
          Enregistrer
        </Button>
      </form>

      <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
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
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
            {passwordError}
          </p>
        )}
        <Button type="submit" disabled={isPending} className="w-fit">
          Changer le mot de passe
        </Button>
      </form>
    </div>
  );
}
