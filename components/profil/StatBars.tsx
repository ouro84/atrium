// components/profil/StatBars.tsx
// Barres horizontales HTML (#196) : la valeur est toujours écrite en texte, la barre est décorative.
// Chaque ligne : nom à gauche, valeur à droite, piste fine sur sa propre ligne (lisible à 320 px,
// sans largeur de libellé fixe).

export interface StatBarItem {
  key: string;
  label: string;
  value: number;
}

export function StatBars({ label, items }: { label: string; items: StatBarItem[] }) {
  const max = Math.max(0, ...items.map(item => item.value));

  return (
    <ul aria-label={label} className="flex flex-col gap-2.5">
      {items.map(item => {
        // Minimum visuel de 2 % pour qu'une petite valeur reste visible ; rien à 0 ni sans maximum.
        const width = item.value > 0 && max > 0 ? Math.max(2, (item.value / max) * 100) : 0;
        return (
          <li key={item.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 text-sm">
            <span className="min-w-0 text-ink [overflow-wrap:anywhere]">{item.label}</span>
            <span className="font-mono text-muted">{item.value}</span>
            <span aria-hidden="true" className="col-span-2 block h-1.5 bg-mat-rule">
              <span className="block h-full bg-ink" style={{ width: `${width}%` }} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
