import { signOut } from '@/lib/auth-actions';
import { Button } from '@/components/ui/Button';

// Déconnexion, en fin de /profil (issue #189) : la nav ne la porte plus. #196 reclassera la section.
export function SessionSection() {
  return (
    <section aria-labelledby="profil-session">
      <h2 id="profil-session" className="font-display mb-6 text-lg font-semibold text-ink">
        Session
      </h2>
      <form action={signOut}>
        <Button type="submit" variant="secondary">
          Se déconnecter
        </Button>
      </form>
    </section>
  );
}
