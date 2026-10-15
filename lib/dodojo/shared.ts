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
  send: 'Envoyer vers Dodojo',
  resend: 'Renvoyer vers Dodojo',
  sent: 'Envoyé dans Dodojo',
  openDodojo: 'Ouvrir Dodojo',
  openProfile: 'Ouvrir le profil',
  retry: 'Réessayer',
  partial: (sent: number, total: number) => `Envoi partiel (${sent}/${total}) — réessayer`,
  sendFailed: 'Envoi vers Dodojo impossible — réessaie plus tard.',
  notConnected: "Dodojo n'est pas connecté.",
  completed: 'Cet élément est déjà coché.',
  alreadySent: 'Déjà envoyé dans Dodojo.',
  resendTitle: 'Renvoyer vers Dodojo ?',
  resendBody: (date: string) =>
    `Déjà envoyé le ${date}. Un nouvel envoi crée un doublon, que Dodojo ne permet pas de supprimer.`,
  resendConfirm: 'Renvoyer',
  sendInProgress: 'Un envoi vers Dodojo est déjà en cours pour cette quête.',
  inDodojo: 'Dans Dodojo',
  syncNow: 'Synchroniser maintenant',
  syncChecked: (count: number) => `${count} élément(s) coché(s)`,
  syncNothing: 'Rien de nouveau dans Dodojo.',
  syncFailed: 'Synchronisation impossible — réessaie plus tard.',
  syncedViaDodojo: 'Coché via Dodojo',
  returnToast: (count: number) => `${count} élément(s) coché(s) via Dodojo depuis ta dernière visite.`,
  archivedOne: (label: string) => `« ${label} » a rejoint le Panthéon.`,
  archivedMany: (count: number) => `${count} cartes ont rejoint le Panthéon.`,
} as const;
