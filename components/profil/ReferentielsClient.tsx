// components/profil/ReferentielsClient.tsx
'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createCategory, toggleCategoryActive, deleteCategory } from '@/lib/referentiels-actions';
import { TYPE_LABELS, TYPE_ICONS } from '@/components/card/CardBase';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { TrashIcon } from './profil-icons';
import type { Category, CardType } from '@/types';

const ELEMENTS = Object.keys(TYPE_LABELS) as CardType[];

// Aplat de type + texte `-ink` (jamais une couleur de type en texte sur le fond).
// Table statique : Tailwind ne voit pas les classes construites dynamiquement.
const TYPE_CHIP_CLASSES: Record<CardType, string> = {
  METAL: 'bg-type-metal text-type-metal-ink',
  EARTH: 'bg-type-earth text-type-earth-ink',
  PLANT: 'bg-type-plant text-type-plant-ink',
  FIRE: 'bg-type-fire text-type-fire-ink',
  WATER: 'bg-type-water text-type-water-ink',
  LIGHTNING: 'bg-type-lightning text-type-lightning-ink',
};

function TypeChip({ element }: { element: CardType }) {
  const Icon = TYPE_ICONS[element];
  return (
    <span
      data-type-chip
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${TYPE_CHIP_CLASSES[element]}`}
    >
      <Icon />
      {TYPE_LABELS[element]}
    </span>
  );
}

/** Interrupteur « active » : pas un bouton d'action, hors primitive `Button`. Cible 44 × 44 px. */
function ActiveSwitch({
  name,
  checked,
  disabled,
  onToggle,
}: {
  name: string;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`${name} active`}
      disabled={disabled}
      onClick={onToggle}
      className="flex min-h-11 min-w-11 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        aria-hidden="true"
        className={`relative inline-block h-6 w-10 rounded-full border transition-colors ${
          checked ? 'border-primary bg-primary' : 'border-border-input bg-surface-raised'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-4.5 w-4.5 rounded-full transition-transform ${
            checked ? 'translate-x-4 bg-on-primary' : 'translate-x-0 bg-muted'
          }`}
        />
      </span>
    </button>
  );
}

export function ReferentielsClient({ initialCategories }: { initialCategories: Category[] }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [element, setElement] = useState<CardType>('METAL');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [confirmingDelete, setConfirmingDelete] = useState<Category | null>(null);

  const activeCount = initialCategories.filter(cat => cat.is_active).length;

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
    <div className="flex flex-col gap-5">
      {initialCategories.length === 0 ? (
        <p className="text-sm text-muted">Aucune catégorie pour l’instant.</p>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">
            {activeCount} {activeCount > 1 ? 'actives' : 'active'} sur {initialCategories.length}
          </p>
          <ul aria-label="Catégories" className="flex flex-col">
            {initialCategories.map(cat => (
              <li
                key={cat.id}
                className="flex flex-wrap items-center gap-x-2 border-b border-mat-rule py-1 first:border-t"
              >
                <span
                  className={`min-w-0 flex-1 basis-36 break-words ${
                    cat.is_active ? 'font-bold text-ink' : 'font-medium text-muted'
                  }`}
                >
                  {cat.name}
                </span>
                <div className="ml-auto flex shrink-0 items-center gap-2">
                  <TypeChip element={cat.element} />
                  <ActiveSwitch
                    name={cat.name}
                    checked={cat.is_active}
                    disabled={isPending}
                    onToggle={() => handleToggle(cat)}
                  />
                  <Button
                    variant="quiet"
                    tone="danger"
                    onClick={() => setConfirmingDelete(cat)}
                    disabled={isPending}
                    aria-label={`Supprimer ${cat.name}`}
                    className="min-w-11 px-0!"
                  >
                    <TrashIcon />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger [overflow-wrap:anywhere]">
          {error}
        </p>
      )}

      <form onSubmit={handleAdd} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_auto] md:items-end">
        <Field label="Nom" id="cat-name">
          {control => (
            <Input
              {...control}
              placeholder="Ex. : Cuisine"
              value={name}
              onChange={e => setName(e.target.value)}
              disabled={isPending}
            />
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
