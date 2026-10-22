import { signOut } from '@/lib/auth-actions';
import { Button } from '@/components/ui/Button';
import { ProfilSection } from './ProfilSection';
import { getProfilSection } from './profil-sections';

// Déconnexion, en fin de /profil (issue #189) : la nav ne la porte plus.
export function SessionSection() {
  const { headingId, title, numeral, intro } = getProfilSection('session');
  return (
    <ProfilSection id={headingId} title={title} numeral={numeral} intro={intro}>
      <form action={signOut}>
        <Button type="submit" variant="secondary">
          Se déconnecter
        </Button>
      </form>
    </ProfilSection>
  );
}
