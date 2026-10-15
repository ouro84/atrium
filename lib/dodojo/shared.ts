// lib/dodojo/shared.ts
// Textes et types Dodojo (RG-25) partagés entre serveur et Client Components.
// Module PUR : aucun import de node:crypto ni de Supabase, sinon un Client
// Component qui l'importe embarquerait du code serveur.

export type DodojoStatus = 'absent' | 'connected' | 'reconnect';

export const DODOJO_MESSAGES = {
  oauthFailed: 'Connexion à Dodojo annulée ou impossible.',
  loginHint: "Connecte-toi d'abord à Dodojo dans ce navigateur, puis reviens ici.",
  expired: 'Connexion Dodojo expirée — reconnecte-la dans ton profil.',
  reconnectNeeded: 'Connexion Dodojo expirée.',
  disconnectTitle: 'Déconnecter Dodojo ?',
  disconnectBody: "Les tâches déjà envoyées restent dans Dodojo. La synchronisation s'arrête.",
  dbError: 'Erreur base de données',
} as const;
