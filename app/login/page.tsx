// Connexion : page serveur mince. L'Entrée (vestibule + billet) vit dans components/salle/entree/ ;
// LoginBillet porte la logique Supabase et les états (composant client). Le titre de l'onglet est
// dans le layout de segment (app/login/layout.tsx).
import { EntreeShell } from '@/components/salle/entree/EntreeShell';
import { LoginBillet } from '@/components/salle/entree/LoginBillet';

export default function LoginPage() {
  return (
    <EntreeShell>
      <LoginBillet />
    </EntreeShell>
  );
}
