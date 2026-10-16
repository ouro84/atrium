import { signOut } from '@/lib/auth-actions';

// Déconnexion, en fin de /profil (issue #189) : la nav ne la porte plus. #196 reclassera la section.
export function SessionSection() {
  return (
    <section aria-labelledby="profil-session">
      <h2 id="profil-session" className="font-display mb-6 text-lg font-semibold text-ink">
        Session
      </h2>
      <form action={signOut}>
        <button
          type="submit"
          className="min-h-11 rounded-md border border-surface-raised px-4 text-sm text-muted transition-colors hover:text-ink"
        >
          Se déconnecter
        </button>
      </form>
    </section>
  );
}
