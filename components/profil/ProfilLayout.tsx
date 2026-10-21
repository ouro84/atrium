// components/profil/ProfilLayout.tsx
// Mise en page de /profil (#196) : titre de salle (RoomTitle, texte mural), puis six sections titrées dans un ordre fixe.
// Composant présentatif : la page serveur lui passe les sections déjà construites.
import type { ReactNode } from 'react';
import { RoomTitle } from '@/components/ui/RoomTitle';
import { ProfilSection } from './ProfilSection';
import { SessionSection } from './SessionSection';

interface ProfilLayoutProps {
  identite: ReactNode;
  stats: ReactNode;
  apparence: ReactNode;
  categories: ReactNode;
  dodojo: ReactNode;
}

export function ProfilLayout({ identite, stats, apparence, categories, dodojo }: ProfilLayoutProps) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-8 sm:px-6 sm:py-12">
      <RoomTitle title="Profil" />
      <ProfilSection id="profil-identite" title="Identité">
        {identite}
      </ProfilSection>
      <ProfilSection id="profil-stats" title="Statistiques">
        {stats}
      </ProfilSection>
      <ProfilSection id="profil-apparence" title="Apparence">
        {apparence}
      </ProfilSection>
      <ProfilSection id="profil-categories" title="Catégories">
        {categories}
      </ProfilSection>
      <ProfilSection id="profil-dodojo" title="Dodojo">
        {dodojo}
      </ProfilSection>
      <SessionSection />
    </div>
  );
}
