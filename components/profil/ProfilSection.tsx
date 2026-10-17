// components/profil/ProfilSection.tsx
// Section titrée de /profil (#196) : le contenu se pose sur le voile de l'atrium,
// un filet gravé fin la sépare de la précédente (pas de panneau).
import type { ReactNode } from 'react';

export function ProfilSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-engrave/25 pt-8">
      <h2 id={id} className="font-display mb-6 text-lg font-semibold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}
