import type { CreatureFamily, CreatureRegister } from '@/lib/creature-design';

export type CardStatus = 'HAND' | 'DECK' | 'ARCHIVED';
export type CardRarity = 'SR' | 'SSR' | 'UR' | 'LR';
export type CardType = 'METAL' | 'EARTH' | 'PLANT' | 'FIRE' | 'WATER' | 'LIGHTNING';
export type CardStage = 'base' | 'nv1' | 'nv2';
export type ShineTier = 'none' | 'holo' | 'holo-supreme';

export interface Card {
  id: string;
  user_id?: string | null;
  status: CardStatus;
  type: CardType;
  category?: string | null;
  rarity: CardRarity;
  hp: number;
  image_prompt_base: string;
  image_prompt_nv1?: string | null;
  image_prompt_nv2?: string | null;
  image_url_base?: string | null;
  image_url_nv1?: string | null;
  image_url_nv2?: string | null;
  cutout_url_base?: string | null;
  cutout_url_nv1?: string | null;
  cutout_url_nv2?: string | null;
  name_base: string;
  lore_base: string;
  name_nv1?: string | null;
  lore_nv1?: string | null;
  name_nv2?: string | null;
  lore_nv2?: string | null;
  attack_1_name: string;
  attack_1_dmg: number;
  attack_2_name?: string | null;
  attack_2_dmg?: number | null;
  created_at?: string;
  archived_at?: string | null;
  last_activity_at?: string;
  origin_title?: string | null;
  origin_rarity_override?: CardRarity | null;
  origin_duration_hours?: number | null;
  origin_comment?: string | null;
  origin_creature_family?: CreatureFamily | null;
  origin_creature_register?: CreatureRegister | null;
}

export interface Quest {
  id: string;
  card_id: string;
  title: string;
  instruction_details: string;
  sequence_order: number;
  is_completed: boolean;
  steps?: QuestStep[];
  /** RG-25 : id de la tâche Dodojo créée par le dernier envoi (null = jamais envoyé). */
  dodojo_task_id?: string | null;
  /** RG-25 : date du dernier envoi vers Dodojo. */
  dodojo_sent_at?: string | null;
  /** RG-26 : date à laquelle la synchro Dodojo a coché cet élément (null = jamais, ou décoché depuis). */
  synced_from_dodojo_at?: string | null;
}

export interface QuestStep {
  id: string;
  quest_id: string;
  sequence_order: number;
  label: string;
  is_completed: boolean;
  /** RG-25 : id de la tâche Dodojo créée par le dernier envoi (null = jamais envoyé). */
  dodojo_task_id?: string | null;
  /** RG-25 : date du dernier envoi vers Dodojo. */
  dodojo_sent_at?: string | null;
  /** RG-26 : date à laquelle la synchro Dodojo a coché cet élément (null = jamais, ou décoché depuis). */
  synced_from_dodojo_at?: string | null;
}

export interface Material {
  id: string;
  card_id: string;
  name: string;
  quantity: string;
  is_acquired: boolean;
}

/**
 * Carte de la Réserve (#192) : chargée avec ses quêtes (sous-étapes dans `steps`) et son
 * matériel, pour ouvrir la fiche en lecture seule. Déclarée ici seulement.
 */
export type ReserveCard = Card & { quests: Quest[]; materials: Material[] };

export interface Category {
  id: string;
  user_id: string;
  name: string;
  element: CardType;
  is_active: boolean;
}

/** Photo du journal d'une carte (RG-23), avec son URL signée de lecture. */
export interface JournalPhoto {
  id: string;
  card_id: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  created_at: string;
  /** URL signée (SIGNED_URL_TTL_S), générée côté serveur — jamais stockée. */
  url: string;
}
