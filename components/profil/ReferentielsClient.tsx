// components/profil/ReferentielsClient.tsx
'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createCategory, toggleCategoryActive, deleteCategory } from '@/lib/referentiels-actions';
import { TYPE_LABELS } from '@/components/card/CardBase';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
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
        <Field label="Nom" id="cat-name">
          {control => (
            <Input {...control} value={name} onChange={e => setName(e.target.value)} disabled={isPending} />
          )}
        </Field>
        <Field label="Élément" id="cat-element">
          {control => (
            <Select
              {...control}
              value={element}
              onChange={e => setElement(e.target.value as CardType)}
              disabled={isPending}
            >
              {ELEMENTS.map(el => (
                <option key={el} value={el}>{TYPE_LABELS[el]}</option>
              ))}
            </Select>
          )}
        </Field>
        <Button type="submit" disabled={isPending}>
          Ajouter
        </Button>
      </form>

      {error && (
        <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider text-muted">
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
                  <Button
                    variant="secondary"
                    onClick={() => handleToggle(cat)}
                    disabled={isPending}
                    aria-label={`${cat.is_active ? 'Désactiver' : 'Activer'} ${cat.name}`}
                  >
                    {cat.is_active ? 'Désactiver' : 'Activer'}
                  </Button>
                  <Button
                    variant="quiet"
                    tone="danger"
                    onClick={() => setConfirmingDelete(cat)}
                    disabled={isPending}
                    aria-label={`Supprimer ${cat.name}`}
                  >
                    Supprimer
                  </Button>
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
