// components/profil/profil-sections.ts
// Données pures des six feuillets du carnet de /profil (#196, Cabinet des feuilles, PR 5) :
// source unique de l'ordre, des titres, des ids de titre, des numéros romains et des intros.
// Les titres sont des noms de région lus par les e2e : ne pas les changer.
import { fnv1a } from '@/lib/texture-placement';

export type ProfilSectionKey = 'identite' | 'stats' | 'apparence' | 'categories' | 'dodojo' | 'session';

export interface ProfilSectionDef {
  key: ProfilSectionKey;
  /** Id du `h2` ; la région en dérive son ancre (`feuilletAnchor`). */
  headingId: string;
  title: string;
  numeral: string;
  intro: string;
}

export const PROFIL_SECTIONS: readonly ProfilSectionDef[] = [
  {
    key: 'identite',
    headingId: 'profil-identite',
    title: 'Identité',
    numeral: 'I',
    intro: 'Ton nom tel qu’il apparaît dans le musée.',
  },
  {
    key: 'stats',
    headingId: 'profil-stats',
    title: 'Statistiques',
    numeral: 'II',
    intro: 'Ce que le musée a vu passer.',
  },
  {
    key: 'apparence',
    headingId: 'profil-apparence',
    title: 'Apparence',
    numeral: 'III',
    intro: 'Le musée de jour ou de nuit. Auto suit l’appareil ; le choix est gardé sur cet appareil seulement.',
  },
  {
    key: 'categories',
    headingId: 'profil-categories',
    title: 'Catégories',
    numeral: 'IV',
    intro: 'Chaque catégorie donne son élément à la carte. Une catégorie désactivée n’est plus proposée à l’Atelier.',
  },
  {
    key: 'dodojo',
    headingId: 'profil-dodojo',
    title: 'Dodojo',
    numeral: 'V',
    intro: 'Envoie tes quêtes dans Dodojo et rapatrie leurs coches.',
  },
  {
    key: 'session',
    headingId: 'profil-session',
    title: 'Session',
    numeral: 'VI',
    intro: 'Tu restes connecté sur cet appareil jusqu’à ce que tu partes.',
  },
];

export function getProfilSection(key: ProfilSectionKey): ProfilSectionDef {
  const section = PROFIL_SECTIONS.find(s => s.key === key);
  if (!section) throw new Error(`Feuillet inconnu : ${key}`);
  return section;
}

/** Ancre de la région d'un feuillet : `profil-stats` donne `feuillet-stats`. */
export function feuilletAnchor(headingId: string): string {
  return `feuillet-${headingId.replace(/^profil-/, '')}`;
}

/** Papier du feuillet (`--color-mat-sheet-N`), tiré par hash de son identifiant. */
export function sheetVariant(headingId: string): 1 | 2 | 3 | 4 {
  return (1 + (fnv1a(`feuillet-${headingId}`) % 4)) as 1 | 2 | 3 | 4;
}
