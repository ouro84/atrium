// lib/llm-prompt.ts
// Construction du prompt de génération de carte, indépendante du fournisseur LLM.
import { STAGE_UNLOCK_THRESHOLDS } from '@/lib/card-evolution';
import type { CardType } from '@/types';
import type { CreatureDesign, CreatureFamily, CreatureRegister } from '@/lib/creature-design';
import { isValidRarity } from '@/lib/rarity';
import { isValidDurationHours, type GenerateOptions } from '@/lib/llm-card';

const ELEMENT_LABELS_FR: Record<CardType, string> = {
  METAL: 'Métal',
  EARTH: 'Terre',
  PLANT: 'Plante',
  FIRE: 'Feu',
  WATER: 'Eau',
  LIGHTNING: 'Foudre',
};

const FAMILY_LABELS_FR: Record<CreatureFamily, string> = {
  'animal-reel': 'animal réel',
  'animal-fantastique': 'animal fantastique',
  'objet-mecanique': 'objet ou machine animé',
  'mineral-elemental': 'minéral ou élémental',
};

const REGISTER_LABELS_FR: Record<CreatureRegister, string> = {
  mignon: 'attachant et néoténique',
  brut: 'grossier et jamais mignon',
  noble: 'impassible et géométrique',
};


export function buildPrompt(
  title: string,
  category: string,
  element: CardType,
  design: CreatureDesign,
  opts?: GenerateOptions
): string {
  const hints: string[] = [];
  // Hints de cohérence : la valeur finale est de toute façon écrasée par
  // applyOverrides, mais on informe le LLM pour que lore/noms/granularité
  // collent à la difficulté/durée imposée (décision issue #20 : hint + écrasement).
  if (opts?.rarity != null && isValidRarity(opts.rarity)) {
    hints.push(`- L'utilisateur IMPOSE la rareté ${opts.rarity} — adapte le lore et les noms à ce niveau de difficulté.`);
  }
  if (opts?.durationHours != null && isValidDurationHours(opts.durationHours)) {
    hints.push(`- L'utilisateur IMPOSE un temps estimé de ${opts.durationHours} h — adapte la granularité des quêtes en conséquence.`);
  }
  const comment = opts?.comment?.trim();
  if (comment) {
    hints.push(`- Précisions de l'utilisateur à prendre en compte : "${comment}"`);
  }
  const hintBlock = hints.length > 0 ? `\n\nContraintes utilisateur :\n${hints.join('\n')}` : '';
  const elementLabel = ELEMENT_LABELS_FR[element];
  const archetypeList = design.archetypes.join(', ');
  const familyLabel = FAMILY_LABELS_FR[design.family];
  const registerLabel = REGISTER_LABELS_FR[design.register];

  return `Tu es un générateur de fiches monstres pour un jeu de cartes à collectionner inspiré de Pokémon TCG Pocket.
Le projet de l'utilisateur est : "${title}" dans la catégorie "${category}".

RÈGLE ABSOLUE DE LANGUE : tout texte destiné à l'utilisateur (noms, lores, titres de quêtes, instruction_details, steps.label, noms de matériaux, noms d'attaques) DOIT être rédigé en FRANÇAIS, sans aucune exception, même si "${title}" ou "${category}" sont en anglais. Seuls les champs image_prompt_* restent en anglais (règle séparée, voir plus bas).

Génère une fiche monstre complète :
- rareté SR/SSR/UR/LR — évalue la DIFFICULTÉ TECHNIQUE, pas le nombre d'étapes :
  - SR = facile, compétence courante (ex: changer une ampoule)
  - SSR = technique, demande de l'attention ou un apprentissage (ex: poser de l'enduit, monter une cuisine IKEA)
  - UR = expert, risque d'erreur élevé ou outil spécialisé requis
  - LR = maîtrise rare, quasi-professionnelle
- HP = temps estimé × 10 (ex: 2h → 20 HP)
- noms et lores CRÉATIFS et SPÉCIFIQUES au projet : évite les noms génériques passe-partout ("Le Titan", "Le Colosse") sans lien avec "${title}" — chaque nom doit référencer un trait concret du projet ou de la catégorie
- 3 noms monstrisés progressifs (base, nv1, nv2) — le nombre de quêtes que TU choisis pour ce projet détermine quels stades sont mécaniquement atteignables (le joueur débloque nv1 à ${STAGE_UNLOCK_THRESHOLDS.nv1} quêtes cochées, nv2 à ${STAGE_UNLOCK_THRESHOLDS.nv2} — impossible d'atteindre un stade si le total de quêtes du projet est inférieur à son seuil). Génère UNIQUEMENT les stades que ce total rend atteignables :
  - < ${STAGE_UNLOCK_THRESHOLDS.nv1} quêtes → omets name_nv1/lore_nv1 ET name_nv2/lore_nv2 (nv1 et nv2 tous les deux inatteignables)
  - entre ${STAGE_UNLOCK_THRESHOLDS.nv1} et ${STAGE_UNLOCK_THRESHOLDS.nv2 - 1} quêtes → génère name_nv1/lore_nv1, mais omets name_nv2/lore_nv2 (nv2 restera inatteignable pour CE projet précis, ne génère jamais de contenu pour un stade que le joueur ne pourra jamais débloquer)
  - ${STAGE_UNLOCK_THRESHOLDS.nv2}+ quêtes → génère les 3 stades
  Ces champs omis doivent être absents du JSON, jamais une chaîne vide
- 3 lores narratifs correspondants (même règle d'omission selon le nombre de quêtes)
- 2 attaques thématiques avec dégâts entiers
- 3 à 15 quêtes tutorées (étapes concrètes, instruction_details = guide détaillé), calibrées sur la complexité RÉELLE du projet plutôt que sur un compte par défaut : projet simple → 3 à 5 quêtes, modéré → 6 à 9, complexe/expert → 10 à 15 (bornes indicatives, pas rigides). Le nombre de quêtes reflète la granularité du projet (nombre d'étapes distinctes), INDÉPENDAMMENT de la rareté : un projet simple peut compter beaucoup d'étapes, un projet expert peut n'en compter que 3. Vise le nombre MINIMAL de quêtes qui couvre fidèlement le projet : ne crée jamais de quête pour une action triviale qui peut être fusionnée avec la précédente/suivante, ne découpe pas artificiellement pour gonfler le compte
- sous-étapes (steps) = EXCEPTION rare, pas la norme : sur l'ensemble des quêtes, omets steps pour la grande majorité, ne les ajoute QUE sur 1 ou 2 quêtes maximum, et seulement si cette quête précise enchaîne plusieurs actions physiquement distinctes et non-triviales (ex: "poser le carrelage" = découper, encoller, poser, joint) qui méritent chacune leur propre case à cocher. Si une quête peut se décrire en une seule action (ex: "acheter les matériaux", "poncer la surface"), n'ajoute JAMAIS de steps. Préfère toujours découper un projet complexe en PLUS de quêtes (jusqu'à 15) plutôt qu'en ajoutant des sous-étapes à une quête existante — un projet qui a besoin de beaucoup de granularité doit avoir 7-10 quêtes avec peu ou pas de steps, jamais 3-4 quêtes chacune truffée de steps
- une IDENTITÉ de créature (creature_identity) et 3 prompts d'illustration progressifs (image_prompt_base, image_prompt_nv1, image_prompt_nv2), tous EN ANGLAIS, décrivant une CRÉATURE/MONSTRE — jamais une photo ni un rendu de l'objet ou du projet lui-même.
  - La créature est de type **${elementLabel}** et appartient à la famille imposée **${familyLabel}** : ces deux contraintes ne sont PAS négociables et ne t'appartiennent pas. Choisis UN seul archétype PARMI CETTE LISTE, celui qui colle le mieux au thème de "${title}"/"${category}" : ${archetypeList}. Ne choisis JAMAIS un archétype hors de cette liste.
  - Son traitement est **${registerLabel}** — le lore et les noms doivent être cohérents avec ce traitement.
  - creature_identity = UNE SEULE FOIS, une phrase courte en anglais nommant les traits INVARIANTS de la créature : forme générale du corps, marquages, deux couleurs dominantes plus un accent, et l'UNIQUE appendice signature qu'elle porte (par exemple une flamme au bout de la queue, une carapace, un joyau central). Ne la répète pas dans les image_prompt_* : le code s'en charge.
  - Chaque image_prompt_* = une phrase courte en anglais décrivant ce que ce stade AJOUTE à l'identité : taille, posture, ornements, intensité. N'y répète ni la palette, ni le style de rendu, ni le cadrage — tout cela est appliqué en code.
  - Applique EXACTEMENT la même règle d'omission par palier que name_nv1/name_nv2 ci-dessus à image_prompt_nv1/image_prompt_nv2.
- au moins 1 matériel nécessaire${hintBlock}`;
}
