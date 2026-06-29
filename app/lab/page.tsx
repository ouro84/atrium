'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';

const CATEGORIES = [
  'Bricolage', 'Tech', 'Jardinage', 'Cuisine', 'Électronique',
  'Menuiserie', 'Peinture', 'Plomberie', 'Électricité', 'Autre',
] as const;

export default function LabPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const form = e.currentTarget;
    const title = (form.elements.namedItem('title') as HTMLInputElement).value.trim();
    const category = (form.elements.namedItem('category') as HTMLSelectElement).value;

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, category }),
      });

      const data = await res.json() as { cardId?: string; error?: string };

      if (!res.ok) {
        setError(data.error ?? 'Erreur inconnue');
        return;
      }

      router.push('/deck');
    } catch {
      setError('Impossible de contacter le serveur. Vérifie ta connexion.');
    } finally {
      setLoading(false);
    }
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
            disabled={loading}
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
            disabled={loading}
            className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
          >
            <option value="">Sélectionner…</option>
            {CATEGORIES.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>

        {error && (
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? 'Invocation en cours…' : 'Invoquer la carte'}
        </button>
      </form>
    </div>
  );
}
