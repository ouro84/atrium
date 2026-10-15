// lib/quest-split.ts
// Découpage IA d'une quête (RG-24, issue #162). Module PUR, importable côté
// client : éligibilité, contexte et prompt, validation stricte de la sortie
// LLM (2 à 5 libellés) et de la liste relue par l'utilisateur avant
// enregistrement. Les appels LLM vivent dans lib/llm.ts, les écritures dans
// lib/quest-edit-actions.ts (splitQuest).
import { STEP_LABEL_MAX, validateStepLabel } from '@/lib/quest-edit';

export const SPLIT_MIN_STEPS = 2;
export const SPLIT_MAX_STEPS = 5;
// La fiche n'impose qu'un minimum à la liste relue ; plafond défensif côté
// serveur (Server Action appelable directement).
export const SPLIT_SAVE_MAX_STEPS = 15;

export const SPLIT_MESSAGES = {
  failed: 'Découpage impossible pour le moment — réessaie.',
  ineligible: 'Cette quête ne peut plus être découpée.',
  minSteps: 'Garde au moins une sous-étape.',
  maxSteps: '15 sous-étapes maximum',
  // Interface (PR b) : absents de la fiche, choisis à l'implémentation.
  menuEntry: "Découper avec l'IA",
  loading: 'Découpage en cours…',
  dodojoBusy: 'Un envoi vers Dodojo est en cours pour cette quête — réessaie dans un instant.',
  dodojoWarning:
    'Cette quête est dans Dodojo : une fois découpée, la synchro ne la cochera plus. Envoie ses sous-étapes vers Dodojo séparément.',
  saved: 'Quête découpée',
} as const;

export type SplitEligibilityInput = { cardStatus: string; isCompleted: boolean; stepCount: number };

// Vérifiée côté serveur à la proposition comme à l'enregistrement
// (guardSplittableQuest) ; côté client, elle ne fait qu'afficher l'entrée.
export function isSplitEligible({ cardStatus, isCompleted, stepCount }: SplitEligibilityInput): boolean {
  return cardStatus === 'HAND' && !isCompleted && stepCount === 0;
}

export type SplitCardSource = { origin_title?: string | null; name_base: string; category?: string | null };
export type SplitQuestSource = { id: string; title: string; instruction_details?: string | null };

export type SplitContext = {
  projectTitle: string;
  category: string | null;
  questTitle: string;
  questDetails: string;
  otherQuestTitles: string[];
};

// Contexte de la fiche : titre du projet (origin_title, repli name_base pour
// les cartes d'avant #133), catégorie, titre et détail de la quête, titres des
// autres quêtes. Ni rareté ni lore.
export function splitContextFrom(
  card: SplitCardSource,
  quest: SplitQuestSource,
  allQuests: ReadonlyArray<{ id: string; title: string }>
): SplitContext {
  return {
    projectTitle: card.origin_title?.trim() || card.name_base,
    category: card.category?.trim() || null,
    questTitle: quest.title,
    questDetails: (quest.instruction_details ?? '').trim(),
    otherQuestTitles: allQuests.filter(q => q.id !== quest.id).map(q => q.title),
  };
}

export function buildSplitPrompt(ctx: SplitContext): string {
  const lines = [
    "Tu aides à découper une étape d'un projet personnel en sous-étapes concrètes.",
    `Projet : "${ctx.projectTitle}"${ctx.category ? ` (catégorie "${ctx.category}")` : ''}.`,
    `Étape à découper : "${ctx.questTitle}".`,
  ];
  if (ctx.questDetails) lines.push(`Détail de l'étape : "${ctx.questDetails}".`);
  if (ctx.otherQuestTitles.length > 0) {
    lines.push('Autres étapes du projet, déjà prévues (ne les reprends pas) :', ...ctx.otherQuestTitles.map(t => `- ${t}`));
  }
  lines.push(
    '',
    `Propose entre ${SPLIT_MIN_STEPS} et ${SPLIT_MAX_STEPS} sous-étapes, dans l'ordre de réalisation :`,
    "- chacune commence par un verbe à l'infinitif et décrit une action concrète, faisable d'une traite ;",
    `- ${STEP_LABEL_MAX} caractères maximum chacune, en FRANÇAIS, sans numérotation ;`,
    '- aucun doublon entre elles ni avec les autres étapes.',
    'Réponds avec un objet JSON { "steps": [ ... ] }.'
  );
  return lines.join('\n');
}

// Bornes 2–5 volontairement absentes du schéma (le SDK Gemini type minItems en
// chaîne) : elles sont dans le prompt et vérifiées par validateSplitResponse.
export const SPLIT_RESPONSE_SCHEMA = {
  type: 'object',
  properties: { steps: { type: 'array', items: { type: 'string' } } },
  required: ['steps'],
};

// Numérotation (« 1. », « 2) ») ou puce (« - », « • », « * ») en tête, retirée
// seulement si elle est suivie d'un espace ou de la fin : « 2.5 mm », « -5 °C »
// et « **Poncer** » restent intacts.
const LEADING_MARKER = /^(?:\d+[.)]|[-•*])(?:\s+|$)/;

function normalizeForDuplicates(label: string): string {
  return label.toLocaleLowerCase('fr').replace(/\s+/g, ' ');
}

// Sortie LLM stricte : hors format → null, la cascade retente puis bascule.
export function validateSplitResponse(data: unknown): string[] | null {
  if (!data || typeof data !== 'object') return null;
  const steps = (data as { steps?: unknown }).steps;
  if (!Array.isArray(steps) || steps.length < SPLIT_MIN_STEPS || steps.length > SPLIT_MAX_STEPS) return null;
  const labels: string[] = [];
  for (const raw of steps) {
    if (typeof raw !== 'string') return null;
    const v = validateStepLabel(raw.trim().replace(LEADING_MARKER, ''));
    if ('error' in v) return null;
    labels.push(v.value);
  }
  return new Set(labels.map(normalizeForDuplicates)).size === labels.length ? labels : null;
}

// Liste relue par l'utilisateur (prévisualisation éditable) : 1 à 15
// libellés, mêmes règles que l'édition RG-19. Les doublons sont permis.
export function validateSplitSteps(raw: unknown): { steps: string[] } | { error: string } {
  if (!Array.isArray(raw) || raw.length === 0) return { error: SPLIT_MESSAGES.minSteps };
  if (raw.length > SPLIT_SAVE_MAX_STEPS) return { error: SPLIT_MESSAGES.maxSteps };
  const steps: string[] = [];
  for (const item of raw) {
    const v = validateStepLabel(item);
    if ('error' in v) return { error: v.error };
    steps.push(v.value);
  }
  return { steps };
}
