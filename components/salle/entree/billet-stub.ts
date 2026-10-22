// components/salle/entree/billet-stub.ts
// État du billet d'entrée (Cabinet des feuilles, PR 4, issue #197) : libellé, numéro, mention au
// crayon, tampon et talon déchiré de chaque écran de l'Entrée. Module PUR (aucun import).
// Le numéro est décoratif et CONSTANT, sans date : la page /offline est précachée et son HTML
// serveur ne doit jamais contenir une valeur du jour.

export type BilletKind = 'login' | 'login-loading' | 'forgot' | 'sent' | 'reset' | 'offline';

export interface BilletStub {
  label: string;
  number: string;
  note: string;
  /** Tampon à l'encre, `null` sans tampon. */
  stamp: string | null;
  /** Talon détaché le long des perforations (connexion en cours). */
  torn: boolean;
}

const STUBS: Record<BilletKind, BilletStub> = {
  login: { label: 'Billet d’entrée', number: 'N° 000417', note: 'Valable de jour comme de nuit', stamp: null, torn: false },
  'login-loading': { label: 'Billet d’entrée', number: 'N° 000417', note: 'Talon détaché, à conserver', stamp: 'COMPOSTÉ', torn: true },
  forgot: { label: 'Demande de duplicata', number: 'N° 000417-D', note: 'Pour un billet égaré', stamp: null, torn: false },
  sent: { label: 'Demande de duplicata', number: 'N° 000417-D', note: 'Envoyé par email', stamp: 'ENVOYÉ', torn: false },
  reset: { label: 'Duplicata', number: 'N° 000417-D', note: 'Remplace le billet égaré', stamp: 'DUPLICATA', torn: false },
  offline: { label: 'Billet d’entrée', number: 'N° 000417', note: 'Valable à la réouverture', stamp: 'FERMÉ', torn: false },
};

export function billetStub(kind: BilletKind): BilletStub {
  return { ...STUBS[kind] };
}
