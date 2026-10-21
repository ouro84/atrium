// Nouveau mot de passe : page serveur mince. L'Entrée (vestibule + billet « duplicata ») vit dans
// components/salle/entree/ ; ResetBillet porte la logique Supabase (composant client). Le titre de
// l'onglet est dans le layout de segment (app/reset-password/layout.tsx).
import { EntreeShell } from '@/components/salle/entree/EntreeShell';
import { ResetBillet } from '@/components/salle/entree/ResetBillet';

export default function ResetPasswordPage() {
  return (
    <EntreeShell>
      <ResetBillet />
    </EntreeShell>
  );
}
