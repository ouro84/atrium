// lib/atelier/etabli.ts
// Logique pure de l'établi du graveur (issue #194, PR c) : options des poinçons,
// durée et PV, champs requis, corps de POST /api/generate, indice du cartel.
// Sans React ni navigateur.

import type { CardRarity, Category } from '@/types';
import { TYPE_LABELS } from '@/lib/card-types';
import type { RevealHint } from '@/lib/reveal';

export const ETABLI_FAMILIES = [
  { value: 'animal-reel', short: 'Bête', full: 'Animal réel' },
  { value: 'animal-fantastique', short: 'Chimère', full: 'Animal fantastique' },
  { value: 'objet-mecanique', short: 'Automate', full: 'Objet ou machine animé' },
  { value: 'mineral-elemental', short: 'Élément', full: 'Minéral ou élémental' },
] as const;

export const ETABLI_REGISTERS = [
  { value: 'mignon', label: 'Attachant' },
  { value: 'brut', label: 'Grossier' },
  { value: 'noble', label: 'Impassible' },
] as const;

const MAX_HOURS = 200;

/** Heures saisies (virgule acceptée) ; `null` si vide, illisible, ≤ 0 ou > 200. */
export function parseHours(raw: string): number | null {
  const text = raw.trim().replace(',', '.');
  if (!text) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value <= 0 || value > MAX_HOURS) return null;
  return value;
}

/** RG-05 : 10 PV = 1 h. */
export function pvForHours(hours: number | null): number | null {
  return hours === null ? null : Math.round(hours * 10);
}

export type MissingField = 'title' | 'category';

export function missingFields(title: string, category: string | null): MissingField[] {
  const missing: MissingField[] = [];
  if (!title.trim()) missing.push('title');
  if (!category) missing.push('category');
  return missing;
}

const FIELD_NAMES: Record<MissingField, string> = {
  title: 'le titre',
  category: 'la catégorie',
};

/** « Requis : … » au repos, « Il manque : … » une fois l'alerte levée ; `''` si rien ne manque. */
export function needText(missing: MissingField[], alert: boolean): string {
  if (missing.length === 0) return '';
  const names = missing.map(field => FIELD_NAMES[field]).join(', ');
  return `${alert ? 'Il manque' : 'Requis'} : ${names}`;
}

export interface EtabliFields {
  title: string;
  category: string;
  rarity: CardRarity | '';
  hoursRaw: string;
  comment: string;
  family: string;
  register: string;
}

/**
 * Corps de `POST /api/generate` : seuls les champs renseignés partent, le back
 * retombe sur la décision LLM (RG-04a / RG-05) pour tout champ absent.
 */
export function buildGeneratePayload(f: EtabliFields): {
  title: string;
  category: string;
  rarity?: string;
  durationHours?: number;
  comment?: string;
  creatureFamily?: string;
  creatureRegister?: string;
} {
  const payload: {
    title: string;
    category: string;
    rarity?: string;
    durationHours?: number;
    comment?: string;
    creatureFamily?: string;
    creatureRegister?: string;
  } = { title: f.title.trim(), category: f.category };
  const hours = parseHours(f.hoursRaw);
  const comment = f.comment.trim();
  if (f.rarity) payload.rarity = f.rarity;
  if (hours !== null) payload.durationHours = hours;
  if (comment) payload.comment = comment;
  if (f.family) payload.creatureFamily = f.family;
  if (f.register) payload.creatureRegister = f.register;
  return payload;
}

/** Indice du cartel avant que la carte existe : type de la catégorie, rareté si forcée. */
export function etabliHint(
  category: Pick<Category, 'element'> | null,
  rarity: CardRarity | ''
): RevealHint | null {
  if (!category) return null;
  const hint: RevealHint = { typeLabel: TYPE_LABELS[category.element] };
  if (rarity) hint.rarity = rarity;
  return hint;
}
