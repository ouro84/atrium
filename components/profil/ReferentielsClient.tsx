// components/profil/ReferentielsClient.tsx
'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createCategory, toggleCategoryActive, deleteCategory } from '@/lib/referentiels-actions';
import { TYPE_LABELS } from '@/components/card/CardBase';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { Category, CardType } from '@/types';

const ELEMENTS = Object.keys(TYPE_LABELS) as CardType[];

export function ReferentielsClient({ initialCategories }: { initialCategories: Category[] }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [element, setElement] = useState<CardType>('METAL');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [confirmingDelete, setConfirmingDelete] = useState<Category | null>(null);

  function handleAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createCategory(name, element);
      if (result.error) {
        setError(result.error);
        return;
      }
      setName('');
      router.refresh();
    });
  }

  function handleToggle(cat: Category) {
    setError(null);
    startTransition(async () => {
      const result = await toggleCategoryActive(cat.id, !cat.is_active);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function handleDelete(cat: Category) {
    setError(null);
    setConfirmingDelete(null);
    startTransition(async () => {
      const result = await deleteCategory(cat.id);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cat-name" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
            Nom
          </label>
          <input
            id="cat-name"
            value={name}
            onChange={e => setName(e.target.value)}
            disabled={isPending}
            className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cat-element" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
            Élément
          </label>
          <select
            id="cat-element"
            value={element}
            onChange={e => setElement(e.target.value as CardType)}
            disabled={isPending}
            className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
          >
            {ELEMENTS.map(el => (
              <option key={el} value={el}>{TYPE_LABELS[el]}</option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Ajouter
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-widest text-muted">
            <th className="pb-2">Nom</th>
            <th className="pb-2">Élément</th>
            <th className="pb-2">Statut</th>
            <th className="pb-2">Actions</th>
          </tr>
        </thead>
        <tbody>
          {initialCategories.map(cat => (
            <tr key={cat.id} className="border-t border-surface-raised">
              <td className="py-2 text-ink">{cat.name}</td>
              <td className="py-2 text-muted">{TYPE_LABELS[cat.element]}</td>
              <td className="py-2 text-muted">{cat.is_active ? 'Active' : 'Inactive'}</td>
              <td className="py-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggle(cat)}
                    disabled={isPending}
                    aria-label={`${cat.is_active ? 'Désactiver' : 'Activer'} ${cat.name}`}
                    className="rounded-md border border-surface-raised px-2 py-1 text-xs text-muted transition-colors hover:text-ink disabled:opacity-50"
                  >
                    {cat.is_active ? 'Désactiver' : 'Activer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(cat)}
                    disabled={isPending}
                    aria-label={`Supprimer ${cat.name}`}
                    className="rounded-md border border-surface-raised px-2 py-1 text-xs text-muted transition-colors hover:border-danger-dim hover:text-danger disabled:opacity-50"
                  >
                    Supprimer
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {confirmingDelete && (
        <ConfirmDialog
          open
          title={`Supprimer la catégorie « ${confirmingDelete.name} » ?`}
          description="Les cartes existantes gardent leur élément, mais ne pourront plus être régénérées."
          confirmLabel="Supprimer"
          onConfirm={() => handleDelete(confirmingDelete)}
          onCancel={() => setConfirmingDelete(null)}
        />
      )}
    </div>
  );
}
