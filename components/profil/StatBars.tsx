// components/profil/StatBars.tsx
// Barres horizontales HTML (#196) : la valeur est toujours écrite en texte, la barre est décorative.

export interface StatBarItem {
  key: string;
  label: string;
  value: number;
}

export function StatBars({ label, items }: { label: string; items: StatBarItem[] }) {
  const max = Math.max(0, ...items.map(item => item.value));

  return (
    <ul aria-label={label} className="flex flex-col gap-2">
      {items.map(item => {
        // Minimum visuel de 2 % pour qu'une petite valeur reste visible ; rien à 0.
        const width = item.value > 0 && max > 0 ? Math.max(2, (item.value / max) * 100) : 0;
        return (
          <li key={item.key} className="flex items-center gap-3 text-sm">
            <span className="w-28 shrink-0 break-words text-muted sm:w-40">{item.label}</span>
            <span aria-hidden="true" className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-primary/15">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
            </span>
            <span className="w-8 shrink-0 text-right font-mono text-ink">{item.value}</span>
          </li>
        );
      })}
    </ul>
  );
}
