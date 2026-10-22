// components/card/inspector/MaterialList.tsx
// Section « Matériaux » de la fiche (région nommée, contrat des tests). Présentationnel.

import type { Material } from '@/types';

export function MaterialList({ materials }: { materials: Material[] }) {
  return (
    <section aria-label="Matériaux">
      <h2 className="font-display mb-3 text-xs font-medium uppercase tracking-wider text-muted">
        Matériaux
      </h2>
      {materials.length === 0 ? (
        <p className="text-sm text-muted">Aucun matériau requis.</p>
      ) : (
        <ul className="flex flex-col gap-1.5" role="list">
          {materials.map(mat => (
            <li key={mat.id} className="flex items-center justify-between text-sm">
              <span className={mat.is_acquired ? 'text-muted line-through' : 'text-ink'}>
                {mat.name}
              </span>
              <span className="font-mono text-xs text-muted">{mat.quantity}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
