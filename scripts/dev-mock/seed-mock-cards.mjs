#!/usr/bin/env node
// scripts/dev-mock/seed-mock-cards.mjs
//
// Duplique les 4 fixtures (une par rareté SR/SSR/UR/LR, texte Lorem Ipsum +
// logo Atrium en guise d'illustration — voir mock-cards.json) dans le compte
// donné, EN PLUS des cartes existantes, pour évaluer le rendu holo/
// CardInspector en grille (Exposition/Réserve) sans consommer de quota
// Gemini/image-gen. Contrairement au mode GENERATE_MOCK_MODE
// (lib/mock-generate.ts), qui repart de zéro (is_completed: false) pour
// rejouer un reveal "frais", ce script préserve la progression d'origine des
// fixtures pour voir directement les stades nv1/nv2.
//
// Usage :
//   set -a && source .env.local && set +a   # charge NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SECRET_KEY
//   node scripts/dev-mock/seed-mock-cards.mjs ton@email.com

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixtures = JSON.parse(readFileSync(join(__dirname, 'mock-cards.json'), 'utf-8'));

const email = process.argv[2];
if (!email) {
  console.error('Usage: node scripts/dev-mock/seed-mock-cards.mjs ton@email.com');
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY manquants (charge .env.local avant de lancer ce script)');
  process.exit(1);
}

const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

async function main() {
  const { data: usersPage, error: usersError } = await admin.auth.admin.listUsers();
  if (usersError) throw usersError;
  const user = usersPage.users.find(u => u.email === email);
  if (!user) {
    console.error(`Utilisateur introuvable : ${email}`);
    process.exit(1);
  }

  for (const fixture of fixtures) {
    const { data: card, error: cardError } = await admin
      .from('cards')
      .insert({ ...fixture.card, status: 'HAND', user_id: user.id })
      .select()
      .single();
    if (cardError || !card) throw cardError ?? new Error('insert carte échoué');

    const { data: insertedQuests, error: questsError } = await admin
      .from('quests')
      .insert(fixture.quests.map(q => ({ ...q, card_id: card.id })))
      .select();
    if (questsError || !insertedQuests) throw questsError ?? new Error('insert quêtes échoué');

    if (fixture.steps.length > 0) {
      const stepsToInsert = fixture.steps.flatMap(s => {
        const quest = insertedQuests.find(q => q.sequence_order === s.quest_sequence_order);
        if (!quest) return [];
        return [{ quest_id: quest.id, sequence_order: s.sequence_order, label: s.label, is_completed: s.is_completed }];
      });
      const { error: stepsError } = await admin.from('quest_steps').insert(stepsToInsert);
      if (stepsError) throw stepsError;
    }

    const { error: materialsError } = await admin
      .from('materials')
      .insert(fixture.materials.map(m => ({ ...m, card_id: card.id })));
    if (materialsError) throw materialsError;

    console.log(`${fixture.card.rarity} — ${card.name_base} (${card.id})`);
  }

  console.log(`\n${fixtures.length} cartes dupliquées pour ${email}. status=HAND — remise-en si l'Exposition est déjà pleine (max 5).`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
