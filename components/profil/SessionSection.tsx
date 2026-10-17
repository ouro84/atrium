import { signOut } from '@/lib/auth-actions';
import { Button } from '@/components/ui/Button';
import { ProfilSection } from './ProfilSection';

// Déconnexion, en fin de /profil (issue #189) : la nav ne la porte plus.
export function SessionSection() {
  return (
    <ProfilSection id="profil-session" title="Session">
      <form action={signOut}>
        <Button type="submit" variant="secondary">
          Se déconnecter
        </Button>
      </form>
    </ProfilSection>
  );
}
