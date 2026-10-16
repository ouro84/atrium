#!/usr/bin/env node
// scripts/dev-mock/seed-audit-cards.mjs
//
// Jeu de données réaliste pour l'audit UI (#152) et la refonte des cartes
// (#153, #188) : 12 cartes dans le compte E2E_USER_EMAIL (JAMAIS un autre) —
// 5 HAND (dont 1 assoupie), 4 DECK, 3 ARCHIVED — avec quêtes, sous-étapes,
// matériel et 2 photos de journal. Textes inventés.
//
// Illustrations : les 12 fixtures de scripts/dev-mock/fixtures/art/ (une par
// carte, retrouvée par le nom de base de la carte, type vérifié contre
// manifest.json) sont uploadées dans card-art/{card_id}/base.webp ; seul
// image_url_base est posé (nv1/nv2 à null : la chaîne de repli de CardBase
// affiche la base). Pas de détourage : le lot scripts/cutout/ s'en charge.
//
// ATTENTION : les specs e2e appellent cleanupUserCards, qui vide le compte e2e.
// Ne seeder que pour une session de travail, puis nettoyer.
//
// Usage :
//   node --env-file=.env.local scripts/dev-mock/seed-audit-cards.mjs --dry-run   # plan, n'écrit rien
//   node --env-file=.env.local scripts/dev-mock/seed-audit-cards.mjs             # insère, écrit seeded-ids.json
//   node --env-file=.env.local scripts/dev-mock/cleanup-audit-cards.mjs          # supprime tout ce qui a été inséré

import { createClient } from '@supabase/supabase-js';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DRY = process.argv.includes('--dry-run');
const IDS_FILE = join(__dirname, 'seeded-ids.json');
const ART_DIR = join(__dirname, 'fixtures', 'art');
const manifest = JSON.parse(readFileSync(join(ART_DIR, 'manifest.json'), 'utf-8'));

const DAY = 86_400_000;
const ago = days => new Date(Date.now() - days * DAY).toISOString();

// q(titre, fait?, sous-étapes?) — sous-étapes : [[label, fait?], ...]
const q = (title, done = false, steps = []) => ({ title, done, steps });

const PLAN = [
  // --- Exposition (HAND) ---
  { status: 'HAND', type: 'PLANT', rarity: 'UR', category: 'Jardinage', origin_title: 'Potager en carrés surélevés', hp: 120,
    names: ['Germelin', 'Ronceval', 'Sylvarbre'], photos: 2, activity: 1,
    attacks: [['Racine traçante', 30], ['Ondée de sève', 60]],
    materials: [['Planches douglas 2 m', '12', true], ['Terreau bio', '6 sacs', false], ['Vis inox', '1 boîte', true]],
    quests: [q('Choisir l’emplacement au soleil', true), q('Acheter le bois', true), q('Monter les cadres', true, [['Couper les planches', true], ['Visser les angles', true]]),
      q('Poser le géotextile', true), q('Remplir de terre', true), q('Planter les tomates', true), q('Installer le goutte-à-goutte', false, [['Acheter le kit', true], ['Poser les tuyaux', false], ['Régler le programmateur', false]]),
      q('Pailler les allées'), q('Première récolte')] },
  { status: 'HAND', type: 'METAL', rarity: 'LR', category: 'Mécanique', origin_title: 'Restaurer une moto ancienne', hp: 400,
    names: ['Pistonnet', 'Cylindror', 'Chromarque'], activity: 2,
    attacks: [['Retour de kick', 50], ['Pleine charge', 140]],
    materials: [['Kit joints moteur', '1', true], ['Peinture réservoir', '1 bombe', false]],
    quests: Array.from({ length: 13 }, (_, i) => q(['Démonter le moteur', 'Sabler le cadre', 'Repeindre le cadre', 'Changer les joints', 'Refaire le carburateur', 'Remonter le moteur', 'Refaire le faisceau', 'Changer les pneus', 'Poser les chromes', 'Régler l’allumage', 'Passer le contrôle technique', 'Refaire la selle', 'Première sortie'][i], i < 11)) },
  { status: 'HAND', type: 'FIRE', rarity: 'SR', category: 'Maison', origin_title: 'Entretenir le poêle à bois', hp: 30,
    names: ['Braisillon', 'Fournaille', 'Pyrarque'], activity: 20, dormant: true,
    attacks: [['Escarbille', 10], ['Bon tirage', 20]],
    materials: [['Cordon d’étanchéité', '2 m', false], ['Vitre céramique', '1', false]],
    quests: [q('Faire ramoner le conduit', true), q('Changer le cordon de porte'), q('Remplacer la vitre'), q('Nettoyer le cendrier'), q('Commander le bois')] },
  { status: 'HAND', type: 'LIGHTNING', rarity: 'SSR', category: 'Tech', origin_title: 'Domotiser l’éclairage', hp: 70,
    names: ['Volticule', 'Ampérion', 'Tonnarque'], activity: 4,
    attacks: [['Court-circuit', 30], ['Arc électrique', 70]],
    materials: [['Ampoules connectées', '8', true], ['Pont Zigbee', '1', true], ['Interrupteurs sans fil', '4', false]],
    quests: [q('Lister les pièces à équiper', true), q('Installer le pont Zigbee', true), q('Appairer les ampoules', true), q('Créer les scènes', true), q('Poser les interrupteurs'), q('Automatiser le coucher du soleil'), q('Documenter la configuration')] },
  { status: 'HAND', type: 'EARTH', rarity: 'SR', category: 'Bricolage', origin_title: 'Monter une étagère murale', hp: 20,
    names: ['Caillouc', 'Rocalien', 'Basaltor'], activity: 6,
    attacks: [['Cheville', 10], ['Niveau à bulle', 20]],
    materials: [['Chevilles Molly', '8', false]],
    quests: [q('Repérer les montants'), q('Percer et cheviller'), q('Fixer les tasseaux')] },
  // --- Réserve (DECK) ---
  { status: 'DECK', type: 'WATER', rarity: 'SR', category: 'Maison', origin_title: 'Détartrer la salle de bain', hp: 40,
    names: ['Gouttelin', 'Ruisselot', 'Abyssard'], activity: 30,
    attacks: [['Jet d’eau', 20], ['Vague', 40]], materials: [],
    quests: [q('Acheter du vinaigre blanc', true), q('Détartrer la robinetterie', true), q('Changer le joint de douche'), q('Nettoyer le pommeau'), q('Refaire le silicone'), q('Aérer')] },
  { status: 'DECK', type: 'LIGHTNING', rarity: 'UR', category: 'Tech', origin_title: 'Monter un serveur domestique', hp: 160,
    names: ['Bitronce', 'Kiloflux', 'Gigarque'], activity: 40,
    attacks: [['Ping', 40], ['Surtension', 90]], materials: [['Disques 4 To', '2', true]],
    quests: Array.from({ length: 8 }, (_, i) => q(['Choisir le matériel', 'Installer l’OS', 'Configurer le RAID', 'Monter le VPN', 'Sauvegardes automatiques', 'Supervision', 'Accès distant', 'Documentation'][i], i < 5)) },
  { status: 'DECK', type: 'METAL', rarity: 'SSR', category: 'Mécanique', origin_title: 'Restaurer une tondeuse', hp: 60,
    names: ['Lamette', 'Coupefer', 'Tranchacier'], activity: 50,
    attacks: [['Affûtage', 20], ['Coupe nette', 50]], materials: [],
    quests: [q('Vidanger le moteur', true), q('Affûter la lame'), q('Changer la bougie'), q('Nettoyer le carter')] },
  { status: 'DECK', type: 'LIGHTNING', rarity: 'LR', category: 'Tech', origin_title: 'Créer un jeu vidéo rétro', hp: 300,
    names: ['Pixelin', 'Spritaure', 'Octobyte'], activity: 60,
    attacks: [['Sprite', 50], ['Boss final', 150]], materials: [],
    quests: Array.from({ length: 12 }, (_, i) => q(`Jalon ${i + 1} : ${['prototype', 'moteur', 'niveaux', 'musique', 'graphismes', 'menus', 'sauvegarde', 'boss', 'tests', 'équilibrage', 'portage', 'sortie'][i]}`, i < 2)) },
  // --- Panthéon (ARCHIVED) ---
  { status: 'ARCHIVED', type: 'PLANT', rarity: 'SSR', category: 'Jardinage', origin_title: 'Tailler la haie de thuyas', hp: 50,
    names: ['Feuillot', 'Haietier', 'Thuyarque'], archived: 45, activity: 45,
    attacks: [['Sécateur', 20], ['Taille-haie', 60]], materials: [],
    quests: Array.from({ length: 10 }, (_, i) => q(`Tronçon ${i + 1}`, true)) },
  { status: 'ARCHIVED', type: 'FIRE', rarity: 'UR', category: 'Cuisine', origin_title: 'Maîtriser le pain au levain', hp: 90,
    names: ['Levainou', 'Fourneau', 'Croûtarque'], archived: 12, activity: 12,
    attacks: [['Pétrissage', 30], ['Cuisson à l’étouffée', 80]], materials: [],
    quests: [q('Lancer le levain', true), q('Rafraîchir 7 jours', true), q('Premier pain', true), q('Maîtriser le façonnage', true), q('Grigne parfaite', true), q('Pain de seigle', true)] },
  { status: 'ARCHIVED', type: 'LIGHTNING', rarity: 'LR', category: 'Tech', origin_title: 'Lancer Atrium', hp: 500,
    names: ['Étincelle', 'Fulgurant', 'Panthéonix'], archived: 3, activity: 3,
    attacks: [['Commit', 60], ['Mise en prod', 200]], materials: [],
    quests: Array.from({ length: 12 }, (_, i) => q(`Sprint ${i + 1}`, true)) },
];


const stageOf = (done, total) => (total === 0 ? 'base' : done >= 10 ? 'nv2' : done >= 4 ? 'nv1' : 'base');

// « Étincelle » devient « etincelle » : nom de la fixture d'illustration de la carte.
const fixtureName = c => c.names[0].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const plan = PLAN.map(c => {
  const art = fixtureName(c);
  const file = join(ART_DIR, `${art}.webp`);
  if (!existsSync(file)) throw new Error(`fixture d'illustration absente : ${file}`);
  if (manifest[art] !== c.type) {
    throw new Error(`fixture ${art} : type ${manifest[art]} dans manifest.json, ${c.type} dans le plan`);
  }
  const done = c.quests.filter(x => x.done).length;
  return { ...c, art, file, done, stage: stageOf(done, c.quests.length) };
});

console.log(`Plan (${plan.length} cartes) — compte ${process.env.E2E_USER_EMAIL ?? '(E2E_USER_EMAIL absent)'}\n`);
for (const c of plan) {
  const steps = c.quests.reduce((n, x) => n + x.steps.length, 0);
  console.log(`${c.status.padEnd(8)} ${c.type.padEnd(9)} ${c.rarity.padEnd(3)} ${c.stage.padEnd(4)} ${String(c.done).padStart(2)}/${String(c.quests.length).padEnd(2)} quêtes` +
    `${steps ? ` +${steps} sous-étapes` : ''}${c.materials.length ? ` · ${c.materials.length} matériel` : ''}` +
    `${c.dormant ? ' · ASSOUPIE (activité −' + c.activity + ' j)' : ''}${c.archived ? ` · archivée −${c.archived} j` : ''}` +
    `${c.photos ? ` · ${c.photos} photos journal` : ''} · art ${c.art}.webp — « ${c.origin_title} »`);
}
if (DRY) { console.log('\n--dry-run : rien n’a été écrit.'); process.exit(0); }

async function main() {
  if (existsSync(IDS_FILE)) throw new Error('seeded-ids.json existe déjà : lancer cleanup-audit-cards.mjs avant de reseeder.');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key || !process.env.E2E_USER_EMAIL) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY / E2E_USER_EMAIL manquants (node --env-file=.env.local …)');
  }
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: users, error: uErr } = await admin.auth.admin.listUsers();
  if (uErr) throw uErr;
  const user = users.users.find(u => u.email === process.env.E2E_USER_EMAIL);
  if (!user) throw new Error('compte e2e introuvable');

  const ids = { userId: user.id, cards: [], photos: [], art: [] };
  const save = () => writeFileSync(IDS_FILE, JSON.stringify(ids, null, 1));
  const must = (res, what) => { if (res.error) throw new Error(`${what}: ${res.error.message}`); return res.data; };

  for (const c of plan) {
    const [nb, n1, n2] = c.names;
    const card = must(await admin.from('cards').insert({
      user_id: user.id, status: c.status, type: c.type, rarity: c.rarity, category: c.category, hp: c.hp,
      origin_title: c.origin_title,
      image_prompt_base: 'audit fixture',
      name_base: nb, name_nv1: n1, name_nv2: n2,
      lore_base: `Né d’un premier pas vers « ${c.origin_title} », il observe tout avec curiosité.`,
      lore_nv1: `Plus sûr de lui, il a déjà vu le projet prendre forme et en réclame davantage.`,
      lore_nv2: `Accompli, il veille sur l’œuvre achevée avec une fierté tranquille.`,
      attack_1_name: c.attacks[0][0], attack_1_dmg: c.attacks[0][1], attack_2_name: c.attacks[1][0], attack_2_dmg: c.attacks[1][1],
      last_activity_at: ago(c.activity), ...(c.archived ? { archived_at: ago(c.archived) } : {}),
    }).select('id').single(), `carte ${c.origin_title}`);
    ids.cards.push(card.id); save();

    // Illustration : la fixture, sous card-art/{card_id}/base.webp (bucket public).
    const artPath = `${card.id}/base.webp`;
    must(await admin.storage.from('card-art').upload(artPath, readFileSync(c.file), { contentType: 'image/webp', upsert: true }), 'upload illustration');
    ids.art.push(artPath); save();
    const { data: pub } = admin.storage.from('card-art').getPublicUrl(artPath);
    const { error: urlError, count } = await admin.from('cards').update({ image_url_base: pub.publicUrl }, { count: 'exact' }).eq('id', card.id);
    if (urlError || !count) throw new Error(`image_url_base: ${urlError?.message ?? 'aucune ligne mise à jour'}`);

    const quests = must(await admin.from('quests').insert(c.quests.map((x, i) => ({
      card_id: card.id, title: x.title, instruction_details: `Étape ${i + 1} du projet « ${c.origin_title} ».`, sequence_order: i + 1, is_completed: x.done,
    }))).select('id,sequence_order'), 'quêtes');
    const steps = c.quests.flatMap((x, i) => x.steps.map(([label, done], j) => ({
      quest_id: quests.find(r => r.sequence_order === i + 1).id, label, sequence_order: j + 1, is_completed: done,
    })));
    if (steps.length) must(await admin.from('quest_steps').insert(steps), 'sous-étapes');
    if (c.materials.length) must(await admin.from('materials').insert(c.materials.map(([name, quantity, is_acquired]) => ({ card_id: card.id, name, quantity, is_acquired }))), 'matériel');

    for (let p = 0; p < (c.photos ?? 0); p++) {
      const res = await fetch(`https://picsum.photos/seed/atrium-audit-${p}/1200/900.webp`);
      if (!res.ok) throw new Error(`photo picsum ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      const path = `${user.id}/${card.id}/audit-${p}.webp`;
      must(await admin.storage.from('card-journal').upload(path, buf, { contentType: 'image/webp', upsert: false }), 'upload photo');
      ids.photos.push(path); save();
      must(await admin.from('card_photos').insert({ card_id: card.id, user_id: user.id, storage_path: path, caption: p === 0 ? 'Les cadres montés' : null, width: 1200, height: 900, created_at: ago(3 - p) }), 'ligne photo');
    }
    console.log('ok', c.origin_title, card.id);
  }
  console.log(`\n${ids.cards.length} cartes, ${ids.photos.length} photos, ${ids.art.length} illustrations insérées. Identifiants : seeded-ids.json`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
