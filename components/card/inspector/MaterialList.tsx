// components/card/inspector/MaterialList.tsx
// Section « Matériaux » de la fiche de conservation (région nommée, contrat des tests ; le
// prototype dit « Matériel », décision #195 : le nom reste). Lignes à filet en tirets, quantité en
// chiffres tabulaires. Présentationnel.

import type { Material } from '@/types';

export function MaterialList({ materials }: { materials: Material[] }) {
  return (
    <section aria-label="Matériaux">
      <h2 className="flex min-h-11 items-center font-body text-sm font-bold tracking-normal text-muted">Matériaux</h2>
      {materials.length === 0 ? (
        <p className="text-sm text-muted">Aucun matériau requis.</p>
      ) : (
        <ul className="flex flex-col" role="list">
          {materials.map(mat => (
            <li key={mat.id} className="flex items-baseline justify-between gap-3 border-b border-dashed border-mat-rule-strong py-2 text-sm">
              <span className={mat.is_acquired ? 'text-muted line-through' : 'text-ink'}>
                {mat.name}
              </span>
              <span className="flex-shrink-0 tabular-nums text-muted">{mat.quantity}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
