// components/atelier/AtelierForm.tsx
'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { Category } from '@/types';
import { RevealOverlay, type GenerateResponse } from './RevealOverlay';

const RARITIES = [
  { value: 'SR', label: 'SR — Facile' },
  { value: 'SSR', label: 'SSR — Technique' },
  { value: 'UR', label: 'UR — Expert' },
  { value: 'LR', label: 'LR — Maîtrise rare' },
] as const;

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

  if (request) {
    return (
      <RevealOverlay
        request={request}
        onComplete={handleOverlayComplete}
        onError={handleOverlayError}
        onSkip={handleOverlaySkip}
      />
    );
  }

  return (
    <div className="mx-auto max-w-lg px-6 py-12">
      <h1 className="font-display mb-2 text-2xl font-semibold tracking-tight text-ink">
        Invocation
      </h1>
      <p className="mb-8 text-sm text-muted">
        Décris ton projet. Un monstre en naîtra.
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="title" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
            Titre du projet
          </label>
          <input
            id="title"
            name="title"
            type="text"
            required
            placeholder="ex: Monter une cuisine IKEA"
            className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none disabled:opacity-50"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="category" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
            Catégorie
          </label>
          <select
            id="category"
            name="category"
            required
            className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
          >
            <option value="">Sélectionner…</option>
            {categories.map(cat => (
              <option key={cat.id} value={cat.name}>{cat.name}</option>
            ))}
          </select>
        </div>

        <details className="rounded-md border border-surface-raised bg-surface">
          <summary className="cursor-pointer select-none px-3 py-2 font-display text-xs font-medium uppercase tracking-widest text-muted">
            Options avancées
          </summary>
          <div className="flex flex-col gap-5 border-t border-surface-raised px-3 py-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="rarity" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
                Rareté (forcée)
              </label>
              <select
                id="rarity"
                name="rarity"
                    defaultValue=""
                className="rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
              >
                <option value="">Laisser le LLM décider</option>
                {RARITIES.map(r => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="durationHours" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
                Durée estimée (heures)
              </label>
              <input
                id="durationHours"
                name="durationHours"
                type="number"
                min="0"
                step="0.5"
                inputMode="decimal"
                placeholder="Laisser vide = LLM décide (10 HP = 1h)"
                    className="rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none disabled:opacity-50"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="comment" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
                Commentaire (contexte)
              </label>
              <textarea
                id="comment"
                name="comment"
                rows={3}
                maxLength={COMMENT_MAX}
                placeholder="ex: J'ai déjà les outils, cuisine de 12m²…"
                    className="resize-y rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none disabled:opacity-50"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="creatureFamily" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
                Famille de créature
              </label>
              <select
                id="creatureFamily"
                name="creatureFamily"
                defaultValue=""
                className="rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
              >
                <option value="">Laisser le tirage décider</option>
                {CREATURE_FAMILY_OPTIONS.map(f => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="creatureRegister" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
                Registre
              </label>
              <select
                id="creatureRegister"
                name="creatureRegister"
                defaultValue=""
                className="rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
              >
                <option value="">Laisser le tirage décider</option>
                {CREATURE_REGISTER_OPTIONS.map(r => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>
          </div>
        </details>

        {error && (
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
        >
          Invoquer la carte
        </button>
      </form>
    </div>
  );
}
