#!/usr/bin/env node
// scripts/perf/seed-perf-art.mjs
//
// Complète le seed d'audit (seed-audit-cards.mjs) pour la mesure de performance (#154) : remplace l'illustration
// de base de chaque carte du compte e2e par une version 1024×720 (taille réelle de la cascade d'images) et
// ajoute un détourage WebP avec alpha 1024×720, pour que la grille passe par le chemin décor + créature.
// Les octets sont synthétiques (fixtures agrandies, masque elliptique) : poids du même ordre que la prod,
// pas identiques. `--pending N` : retire l'illustration de N cartes HAND (mesure du polling).
//
// Usage : node --env-file=.env.local scripts/perf/seed-perf-art.mjs [--pending N]
// Nettoyage : cleanup-audit-cards.mjs (supprime card-art/{id}/*).

import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'dev-mock');
const ids = JSON.parse(readFileSync(join(root, 'seeded-ids.json'), 'utf-8'));
const pendingIdx = process.argv.indexOf('--pending');
const pendingN = pendingIdx >= 0 ? Number(process.argv[pendingIdx + 1]) || 0 : 0;
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
  throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY absentes : lancer avec node --env-file=.env.local');
}
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

const W = 1024, H = 720;
const mask = Buffer.from(`<svg width="${W}" height="${H}"><ellipse cx="${W / 2}" cy="${H / 2}" rx="${W * 0.36}" ry="${H * 0.46}" fill="#fff"/></svg>`);
const { data: cards, error } = await admin.from('cards').select('id,name_base,status,image_url_base').in('id', ids.cards);
if (error) throw error;
let pending = 0;
for (const c of cards) {
  const key = c.name_base.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const src = readFileSync(join(root, 'fixtures', 'art', `${key}.webp`));
  const base = await sharp(src).resize(W, H, { fit: 'cover' }).webp({ quality: 82 }).toBuffer();
  const cut = await sharp(base).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).webp({ quality: 82, alphaQuality: 90 }).toBuffer();
  const up = async (name, buf) => {
    const path = `${c.id}/${name}`;
    const r = await admin.storage.from('card-art').upload(path, buf, { contentType: 'image/webp', upsert: true });
    if (r.error) throw r.error;
    return admin.storage.from('card-art').getPublicUrl(path).data.publicUrl + `?v=${Date.now()}`;
  };
  const imageUrl = await up('base.webp', base);
  const cutoutUrl = await up('base-cutout.webp', cut);
  const dropArt = c.status === 'HAND' && pending < pendingN;
  if (dropArt) pending++;
  const patch = dropArt ? { image_url_base: null, cutout_url_base: null } : { image_url_base: imageUrl, cutout_url_base: cutoutUrl };
  const { error: e2, count } = await admin.from('cards').update(patch, { count: 'exact' }).eq('id', c.id);
  if (e2 || !count) throw new Error(`update ${c.id}: ${e2?.message ?? '0 ligne'}`);
  console.log(c.status.padEnd(8), c.name_base.padEnd(12), `base ${(base.length / 1024).toFixed(0)} Ko, détourage ${(cut.length / 1024).toFixed(0)} Ko`, dropArt ? '(sans illustration)' : '');
}
