// lib/creature-design.ts
// Charte de design des créatures (issue #142). Module PUR : ni Supabase, ni
// réseau, ni variable d'environnement — il est appelé aussi bien depuis la
// route de génération que depuis les Server Actions de retry.
//
// Deux axes orthogonaux, tirés en code et non par le LLM :
//   - `family`   : ce QUE la créature est (animal réel, animal fantastique,
//                  objet-mécanique, minéral-élémental). Pilote la liste
//                  d'archétypes proposée au LLM et le mécanisme d'escalade.
//   - `register` : COMMENT elle est traitée (mignon, brut, noble). Pilote le
//                  suffixe de style, jamais la liste d'archétypes.
//
// Pourquoi en code et pas dans le prompt : l'issue #131 avait laissé le choix
// de l'espèce au LLM avec une consigne de diversité en prose. Résultat observé
// en usage réel, trois cartes sur quatre étaient un insecte. Un modèle à
// température basse a un favori dans une liste plate et y reste. Le tirage par
// hash est déterministe, testable et gratuit.

import type { CardType } from '@/types';

export type CreatureFamily =
  | 'animal-reel'
  | 'animal-fantastique'
  | 'objet-mecanique'
  | 'mineral-elemental';

export type CreatureRegister = 'mignon' | 'brut' | 'noble';

export const CREATURE_FAMILIES: readonly CreatureFamily[] = [
  'animal-reel',
  'animal-fantastique',
  'objet-mecanique',
  'mineral-elemental',
];

export const CREATURE_REGISTERS: readonly CreatureRegister[] = ['mignon', 'brut', 'noble'];

// Poids du registre : 4/3/3. « mignon » reste le plus probable sans dominer —
// la spec (§ 4.7) montre que le corpus Pokémon compte de nombreuses lignes qui
// ne sont mignonnes à aucun stade (Racaillou, Onix, Voltorbe, Cacturne).
const REGISTER_SLOTS: readonly CreatureRegister[] = [
  'mignon',
  'mignon',
  'mignon',
  'mignon',
  'brut',
  'brut',
  'brut',
  'noble',
  'noble',
  'noble',
];

// 24 cases (6 éléments x 4 familles), 3 archétypes chacune. Le typage
// `Record<CardType, Record<CreatureFamily, ...>>` fait échouer la compilation
// si un 7e élément ou une 5e famille est ajouté sans peupler les cases.
// Un archétype hors de la case résolue est interdit côté prompt.
export const CREATURE_ARCHETYPES: Record<CardType, Record<CreatureFamily, readonly string[]>> = {
  FIRE: {
    'animal-reel': ['salamandre', 'chien de meute', 'taureau'],
    'animal-fantastique': ['dragonnet', 'phénix', 'chimère à crinière de flammes'],
    'objet-mecanique': ['forge ambulante', 'lanterne-braise', 'chaudron animé'],
    'mineral-elemental': ['coulée de lave vivante', 'braise incandescente', 'obsidienne fissurée'],
  },
  WATER: {
    'animal-reel': ['poisson', 'grenouille', 'tortue aquatique'],
    'animal-fantastique': ['serpent de mer', 'hippocampe royal', 'kraken miniature'],
    'objet-mecanique': ['pompe à eau animée', 'scaphandre vivant', 'arrosoir de cuivre'],
    'mineral-elemental': ['coquillage nacré', 'méduse translucide', 'corail vivant'],
  },
  LIGHTNING: {
    'animal-reel': ['rongeur', 'oiseau rapace', 'félin véloce'],
    'animal-fantastique': ['dragon de foudre', 'oiseau-tonnerre', 'lièvre-éclair à cornes'],
    'objet-mecanique': ['bobine électrique', 'ampoule animée', 'dynamo sur pattes'],
    'mineral-elemental': ['noyau de plasma', 'quartz électrostatique', 'sphère de foudre'],
  },
  PLANT: {
    'animal-reel': ['reptile feuillu', 'petit mammifère mousseux', 'insecte-feuille'],
    'animal-fantastique': ['dryade animale', 'cerf à ramure fleurie', 'dragonnet de lianes'],
    'objet-mecanique': ['arrosoir animé', 'sécateur vivant', 'pot de terre cuite sur pattes'],
    'mineral-elemental': ['champignon ambulant', 'bourgeon flottant', 'cactus vivant'],
  },
  EARTH: {
    'animal-reel': ['blaireau fouisseur', 'sanglier cuirassé', 'pangolin'],
    'animal-fantastique': ['dinosaure cuirassé', 'golem-bête', 'tortue-montagne'],
    'objet-mecanique': ['pelle animée', 'brouette vivante', 'marteau-tailleur sur pattes'],
    'mineral-elemental': ['amas de galets', 'totem de pierre', 'cristal de géode'],
  },
  METAL: {
    'animal-reel': [
      "hérisson à piquants d'acier",
      "crabe à pinces d'acier",
      'oiseau à plumage de tôle',
    ],
    'animal-fantastique': ["dragon d'acier", 'griffon blindé', 'mante-lame'],
    'objet-mecanique': ['automate à engrenages', 'boîte à outils animée', 'clé à molette vivante'],
    'mineral-elemental': ['noyau magnétique', 'lingot vivant', 'aimant à âme'],
  },
};

export function isValidCreatureFamily(v: unknown): v is CreatureFamily {
  return typeof v === 'string' && (CREATURE_FAMILIES as readonly string[]).includes(v);
}

export function isValidCreatureRegister(v: unknown): v is CreatureRegister {
  return typeof v === 'string' && (CREATURE_REGISTERS as readonly string[]).includes(v);
}

export type CreatureDesign = {
  family: CreatureFamily;
  register: CreatureRegister;
  archetypes: readonly string[];
};

// FNV-1a 32 bits. Choisi pour être court, sans dépendance, et stable dans le
// temps : la valeur ne doit jamais changer entre deux versions du code, sinon
// une carte régénérée changerait de créature.
function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

// Deux sels distincts pour que les deux axes ne soient pas corrélés : sans
// cela, une famille donnée entraînerait toujours le même registre.
function drawKey(salt: string, element: CardType, title: string): string {
  return `${salt}:${element}:${title.trim().toLowerCase()}`;
}

export function resolveCreatureDesign(args: {
  title: string;
  element: CardType;
  familyOverride?: CreatureFamily | null;
  registerOverride?: CreatureRegister | null;
}): CreatureDesign {
  const { title, element, familyOverride, registerOverride } = args;

  const family =
    familyOverride != null
      ? familyOverride
      : CREATURE_FAMILIES[hashString(drawKey('family', element, title)) % CREATURE_FAMILIES.length];

  const register =
    registerOverride != null
      ? registerOverride
      : REGISTER_SLOTS[hashString(drawKey('register', element, title)) % REGISTER_SLOTS.length];

  return { family, register, archetypes: CREATURE_ARCHETYPES[element][family] };
}

// Le design d'une carte existante est re-dérivable : le hash est une fonction
// pure de (origin_title, type), et une surcharge éventuelle est persistée
// (#142). Les cartes créées avant l'issue #133 n'ont pas d'origin_title — on
// retombe alors sur un titre vide (design neutre) plutôt que de refuser.
// Source unique pour regenerateCardImage et la génération de stade (RG-20).
export function resolveCardDesign(row: {
  origin_title: string | null;
  type: CardType;
  origin_creature_family: CreatureFamily | null;
  origin_creature_register: CreatureRegister | null;
}): CreatureDesign {
  return resolveCreatureDesign({
    title: row.origin_title ?? '',
    element: row.type,
    familyOverride: row.origin_creature_family,
    registerOverride: row.origin_creature_register,
  });
}
