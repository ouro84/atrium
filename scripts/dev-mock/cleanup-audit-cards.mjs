#!/usr/bin/env node
// scripts/dev-mock/cleanup-audit-cards.mjs
//
// Supprime exactement ce que seed-audit-cards.mjs a inséré (seeded-ids.json),
// dans l'ordre : photos du journal (card-journal), fichiers card-art listés ET
// tout card-art/{card_id}/* des cartes seedées (détourages produits entre-temps
// par le lot scripts/cutout/), puis les cartes (cascade quêtes, sous-étapes,
// matériel, lignes card_photos), puis seeded-ids.json. La cascade SQL ne touche
// jamais Storage : d'où le nettoyage explicite des buckets d'abord.
//
// Usage : node --env-file=.env.local scripts/dev-mock/cleanup-audit-cards.mjs

import { createClient } from '@supabase/supabase-js';
import { readFileSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const IDS_FILE = join(__dirname, 'seeded-ids.json');

async function main() {
  if (!existsSync(IDS_FILE)) {
    console.log('Rien à nettoyer (seeded-ids.json absent).');
    return;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY manquants (node --env-file=.env.local …)');
  }
  const ids = JSON.parse(readFileSync(IDS_FILE, 'utf-8'));
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

  if (ids.photos?.length) {
    const { error } = await admin.storage.from('card-journal').remove(ids.photos);
    if (error) throw new Error(`photos: ${error.message}`);
  }

  // card-art : les chemins listés, plus tout le dossier de chaque carte seedée.
  const artPaths = new Set(ids.art ?? []);
  for (const cardId of ids.cards ?? []) {
    const { data: files, error } = await admin.storage.from('card-art').list(cardId, { limit: 100 });
    if (error) throw new Error(`liste card-art/${cardId}: ${error.message}`);
    for (const f of files ?? []) artPaths.add(`${cardId}/${f.name}`);
  }
  if (artPaths.size) {
    const { error } = await admin.storage.from('card-art').remove([...artPaths]);
    if (error) throw new Error(`card-art: ${error.message}`);
  }

  if (ids.cards?.length) {
    const { error, count } = await admin
      .from('cards')
      .delete({ count: 'exact' })
      .in('id', ids.cards)
      .eq('user_id', ids.userId);
    if (error) throw new Error(`cartes: ${error.message}`);
    console.log(
      `${count} cartes supprimées, ${ids.photos?.length ?? 0} photos et ${artPaths.size} fichiers card-art supprimés.`
    );
  }
  rmSync(IDS_FILE);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
