// scripts/backfill-purge-unreachable-stages.mjs
// Reprise de l'existant (issue #89). Avant le fix de lib/gemini.ts, le prompt
// n'omettait name_nv2/lore_nv2/image_prompt_nv2/image_url_nv2 que sous 4
// quêtes — le même seuil que nv1 — alors que nv2 exige 10 quêtes COMPLÉTÉES
// (donc >= 10 quêtes au total pour être un jour atteignable, cf.
// STAGE_UNLOCK_THRESHOLDS dans lib/card-evolution.ts, à resynchroniser ici si
// ces seuils changent). Toute carte déjà générée avec 4 à 9 quêtes au total a
// donc du contenu nv2 (texte + illustration) qui ne sera JAMAIS affichable.
//
// Ce script purge, pour chaque carte existante, le contenu d'un stade
// mécaniquement inatteignable compte tenu de son nombre de quêtes total :
// colonnes nv1/nv2 (name/lore/image_prompt/image_url) nullées en base, ET
// illustration correspondante supprimée du bucket Storage "card-art" (pour
// libérer l'espace, pas seulement débrancher la référence).
//
// Exécution manuelle uniquement (pas un step CI/migration auto-appliquée) :
//
//   Dry-run (affiche ce qui serait purgé, ne modifie rien) :
//     SUPABASE_SECRET_KEY=... NEXT_PUBLIC_SUPABASE_URL=... node scripts/backfill-purge-unreachable-stages.mjs
//
//   Application réelle (purge Storage + nulle les colonnes) :
//     SUPABASE_SECRET_KEY=... NEXT_PUBLIC_SUPABASE_URL=... node scripts/backfill-purge-unreachable-stages.mjs --apply
//
// SUPABASE_SECRET_KEY bypasse la RLS (clé service) — ne jamais committer de
// valeur, ne jamais exécuter côté client (même convention que e2e/helpers/admin.ts).

import { createClient } from '@supabase/supabase-js';

const STAGE_UNLOCK_THRESHOLDS = { nv1: 4, nv2: 10 };

const APPLY = process.argv.includes('--apply');

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY manquants');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

async function purgeStageImage(supabase, cardId, stage) {
  const { data: files, error } = await supabase.storage.from('card-art').list(cardId);
  if (error) {
    console.error(`  [storage] list échouée pour ${cardId}: ${error.message}`);
    return;
  }
  const targets = (files ?? [])
    .filter(f => f.name.startsWith(`${stage}.`))
    .map(f => `${cardId}/${f.name}`);
  if (targets.length === 0) return;

  console.log(`  [storage] ${APPLY ? 'suppression' : 'à supprimer'} : ${targets.join(', ')}`);
  if (!APPLY) return;

  const { error: removeError } = await supabase.storage.from('card-art').remove(targets);
  if (removeError) console.error(`  [storage] suppression échouée: ${removeError.message}`);
}

async function main() {
  const supabase = admin();

  const { data: cards, error: cardsError } = await supabase
    .from('cards')
    .select('id, name_nv1, lore_nv1, image_prompt_nv1, image_url_nv1, name_nv2, lore_nv2, image_prompt_nv2, image_url_nv2');
  if (cardsError) throw new Error(cardsError.message);

  const { data: quests, error: questsError } = await supabase.from('quests').select('card_id');
  if (questsError) throw new Error(questsError.message);

  const totalsByCard = new Map();
  for (const q of quests ?? []) {
    totalsByCard.set(q.card_id, (totalsByCard.get(q.card_id) ?? 0) + 1);
  }

  let purgedNv1 = 0;
  let purgedNv2 = 0;

  for (const card of cards ?? []) {
    const questsTotal = totalsByCard.get(card.id) ?? 0;

    const hasNv1Content =
      card.name_nv1 != null || card.lore_nv1 != null || card.image_prompt_nv1 != null || card.image_url_nv1 != null;
    const hasNv2Content =
      card.name_nv2 != null || card.lore_nv2 != null || card.image_prompt_nv2 != null || card.image_url_nv2 != null;

    const purgeNv1 = hasNv1Content && questsTotal < STAGE_UNLOCK_THRESHOLDS.nv1;
    const purgeNv2 = hasNv2Content && questsTotal < STAGE_UNLOCK_THRESHOLDS.nv2;

    if (!purgeNv1 && !purgeNv2) continue;

    console.log(`Carte ${card.id} (${questsTotal} quêtes au total) :`);

    if (purgeNv1) {
      console.log('  nv1 inatteignable (< 4 quêtes) → purge name_nv1/lore_nv1/image_prompt_nv1/image_url_nv1');
      await purgeStageImage(supabase, card.id, 'nv1');
      purgedNv1++;
    }
    if (purgeNv2) {
      console.log('  nv2 inatteignable (< 10 quêtes) → purge name_nv2/lore_nv2/image_prompt_nv2/image_url_nv2');
      await purgeStageImage(supabase, card.id, 'nv2');
      purgedNv2++;
    }

    if (APPLY) {
      const update = {};
      if (purgeNv1) Object.assign(update, { name_nv1: null, lore_nv1: null, image_prompt_nv1: null, image_url_nv1: null });
      if (purgeNv2) Object.assign(update, { name_nv2: null, lore_nv2: null, image_prompt_nv2: null, image_url_nv2: null });
      const { error: updateError } = await supabase.from('cards').update(update).eq('id', card.id);
      if (updateError) console.error(`  [db] update échouée: ${updateError.message}`);
    }
  }

  console.log(`\n${APPLY ? 'Purgé' : 'À purger'} : ${purgedNv1} carte(s) nv1, ${purgedNv2} carte(s) nv2.`);
  if (!APPLY) console.log('Dry-run — relancer avec --apply pour appliquer.');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
