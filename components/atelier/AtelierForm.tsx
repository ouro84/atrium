// components/atelier/AtelierForm.tsx
'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { Category } from '@/types';
import { VALID_RARITIES, RARITY_LABELS } from '@/lib/rarity';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { RevealOverlay, type GenerateResponse } from './RevealOverlay';

const COMMENT_MAX = 500;

const CREATURE_FAMILY_OPTIONS = [
  { value: 'animal-reel', label: 'Animal réel' },
  { value: 'animal-fantastique', label: 'Animal fantastique' },
  { value: 'objet-mecanique', label: 'Objet ou machine animé' },
  { value: 'mineral-elemental', label: 'Minéral ou élémental' },
] as const;

const CREATURE_REGISTER_OPTIONS = [
  { value: 'mignon', label: 'Attachant' },
  { value: 'brut', label: 'Grossier' },
  { value: 'noble', label: 'Impassible' },
] as const;

export function AtelierForm({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [request, setRequest] = useState<Promise<GenerateResponse> | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const form = e.currentTarget;
    const title = (form.elements.namedItem('title') as HTMLInputElement).value.trim();
    const category = (form.elements.namedItem('category') as HTMLSelectElement).value;
    const rarity = (form.elements.namedItem('rarity') as HTMLSelectElement).value;
    const durationRaw = (form.elements.namedItem('durationHours') as HTMLInputElement).value.trim();
    const comment = (form.elements.namedItem('comment') as HTMLTextAreaElement).value.trim();
    const creatureFamily = (form.elements.namedItem('creatureFamily') as HTMLSelectElement).value;
    const creatureRegister = (form.elements.namedItem('creatureRegister') as HTMLSelectElement).value;

    // On n'envoie que les champs avancés réellement renseignés : le back
    // retombe sur la décision LLM (RG-04a / RG-05) pour tout champ absent.
    const payload: {
      title: string;
      category: string;
      rarity?: string;
      durationHours?: number;
      comment?: string;
      creatureFamily?: string;
      creatureRegister?: string;
    } = { title, category };
    if (rarity) payload.rarity = rarity;
    if (durationRaw) payload.durationHours = Number(durationRaw);
    if (comment) payload.comment = comment;
    if (creatureFamily) payload.creatureFamily = creatureFamily;
    if (creatureRegister) payload.creatureRegister = creatureRegister;

    const req = fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(async res => {
        const data = (await res.json()) as { cardId?: string; status?: 'HAND' | 'DECK'; error?: string };
        if (!res.ok) return { error: data.error ?? 'Erreur inconnue' };
        return { cardId: data.cardId!, status: data.status! };
      })
      .catch(() => ({ error: 'Impossible de contacter le serveur. Vérifie ta connexion.' }));

    setRequest(req);
  }

  function handleOverlayComplete(status: 'HAND' | 'DECK') {
    router.push(status === 'HAND' ? '/exposition' : '/reserve');
  }

  function handleOverlaySkip(status: 'HAND' | 'DECK') {
    router.push(status === 'HAND' ? '/exposition' : '/reserve');
  }

  function handleOverlayError(message: string) {
    setError(message);
    setRequest(null);
  }

  return (
    <>
      {request && (
        <RevealOverlay
          request={request}
          onComplete={handleOverlayComplete}
          onError={handleOverlayError}
          onSkip={handleOverlaySkip}
        />
      )}
      {/* Le formulaire (non contrôlé) reste monté sous l'overlay, masqué : en cas
          d'échec de génération, toute la saisie revient telle quelle (#194). */}
      <div className="mx-auto max-w-lg px-6 py-12" hidden={request !== null}>
        <h1 className="font-display mb-2 text-2xl font-semibold text-ink">
          Invocation
        </h1>
        <p className="mb-8 text-sm text-muted">
          Décris ton projet. Un monstre en naîtra.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <Field label="Titre du projet" id="title">
            {control => (
              <Input
                {...control}
                name="title"
                type="text"
                required
                placeholder="ex: Monter une cuisine IKEA"
                className="placeholder:text-muted"
              />
            )}
          </Field>

          <Field label="Catégorie" id="category">
            {control => (
              <Select {...control} name="category" required>
                <option value="">Sélectionner…</option>
                {categories.map(cat => (
                  <option key={cat.id} value={cat.name}>{cat.name}</option>
                ))}
              </Select>
            )}
          </Field>

          <details className="rounded-md border border-surface-raised bg-surface">
            <summary className="cursor-pointer select-none px-3 py-2 font-display text-xs font-medium uppercase tracking-wider text-muted">
              Options avancées
            </summary>
            <div className="flex flex-col gap-5 border-t border-surface-raised px-3 py-4">
              <Field label="Rareté (forcée)" id="rarity">
                {control => (
                  <Select {...control} name="rarity" defaultValue="">
                    <option value="">Laisser l&apos;Atelier décider</option>
                    {VALID_RARITIES.map(r => (
                      <option key={r} value={r}>{RARITY_LABELS[r]}</option>
                    ))}
                  </Select>
                )}
              </Field>

              <Field label="Durée estimée (heures)" id="durationHours">
                {control => (
                  <Input
                    {...control}
                    name="durationHours"
                    type="number"
                    min="0"
                    step="0.5"
                    inputMode="decimal"
                    placeholder="Laisser vide = l'Atelier décide (10 PV = 1 h)"
                    className="placeholder:text-muted"
                  />
                )}
              </Field>

              <Field label="Commentaire (contexte)" id="comment">
                {control => (
                  <Textarea
                    {...control}
                    name="comment"
                    rows={3}
                    maxLength={COMMENT_MAX}
                    placeholder="ex: J'ai déjà les outils, cuisine de 12m²…"
                    className="resize-y placeholder:text-muted"
                  />
                )}
              </Field>

              <Field label="Famille de créature" id="creatureFamily">
                {control => (
                  <Select {...control} name="creatureFamily" defaultValue="">
                    <option value="">Laisser l&apos;Atelier décider</option>
                    {CREATURE_FAMILY_OPTIONS.map(f => (
                      <option key={f.value} value={f.value}>{f.label}</option>
                    ))}
                  </Select>
                )}
              </Field>

              <Field label="Registre" id="creatureRegister">
                {control => (
                  <Select {...control} name="creatureRegister" defaultValue="">
                    <option value="">Laisser l&apos;Atelier décider</option>
                    {CREATURE_REGISTER_OPTIONS.map(r => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
          </details>

          {error && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          <Button type="submit">
            Invoquer la carte
          </Button>
        </form>
      </div>
    </>
  );
}
