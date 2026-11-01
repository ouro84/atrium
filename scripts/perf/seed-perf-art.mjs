#!/usr/bin/env node
// scripts/perf/seed-perf-art.mjs
//
// Complète le seed d'audit (seed-audit-cards.mjs) pour la mesure de performance (#154) : remplace l'illustration
// de base de chaque carte du compte e2e par une version 1024×720 (taille réelle de la cascade d'images) et
// ajoute un détourage WebP avec alpha 1024×720, pour que la grille passe par le chemin décor + créature.
// Les octets sont synthétiques (fixtures agrandies, masque elliptique) : poids du même ordre que la prod,
// pas identiques. `--pending N` : retire l'illustration de N cartes HAND (mesure du polling).
// `--real` : copie à la place de VRAIES illustrations et détourages (lecture seule du stockage public `card-art`
// des autres cartes de la base, réparties du plus léger au plus lourd) : seule façon de mesurer le gain d'un
// redimensionnement, l'art synthétique étant déjà minuscule (20 à 60 Ko).
//
// Usage : node --env-file=.env.local scripts/perf/seed-perf-art.mjs [--pending N] [--real]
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
const real = process.argv.includes('--real');
// Pool d'illustrations réelles (cartes hors compte e2e), triées par poids de l'illustration de base.
let pool = [];
if (real) {
  const { data: others, error: e0 } = await admin.from('cards').select('id,image_url_base,cutout_url_base')
    .like('image_url_base', '%/storage/v1/object/public/card-art/%').not('id', 'in', `(${ids.cards.join(',')})`).limit(60);
  if (e0) throw e0;
  const sized = await Promise.all(others.map(async o => ({ ...o, size: Number((await fetch(o.image_url_base, { method: 'HEAD' })).headers.get('content-length')) || 0 })));
  pool = sized.filter(o => o.size > 0).sort((a, b) => a.size - b.size);
  if (pool.length < 3) throw new Error('moins de 3 illustrations réelles disponibles pour --real');
}
let pending = 0;
let n = 0;
for (const c of cards) {
  const pick = real ? pool[Math.min(pool.length - 1, Math.floor((n++ * pool.length) / cards.length))] : null;
  const key = c.name_base.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const base = pick ? null : await sharp(readFileSync(join(root, 'fixtures', 'art', `${key}.webp`))).resize(W, H, { fit: 'cover' }).webp({ quality: 82 }).toBuffer();
  const cut = pick ? null : await sharp(base).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).webp({ quality: 82, alphaQuality: 90 }).toBuffer();
  const up = async (name, buf, contentType = 'image/webp') => {
    const path = `${c.id}/${name}`;
    const r = await admin.storage.from('card-art').upload(path, buf, { contentType, upsert: true });
    if (r.error) throw r.error;
    return admin.storage.from('card-art').getPublicUrl(path).data.publicUrl + `?v=${Date.now()}`;
  };
  let imageUrl, cutoutUrl, kb = '';
  if (pick) {
    const grab = async url => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`téléchargement ${res.status} : ${url.split('?')[0]}`);
      const type = res.headers.get('content-type') ?? 'image/webp';
      return { buf: Buffer.from(await res.arrayBuffer()), type, ext: type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'webp' };
    };
    // Une carte réelle sans détourage (lot BiRefNet pas encore passé) garde l'illustration brute : c'est le cas lourd.
    const a = await grab(pick.image_url_base);
    const b = pick.cutout_url_base ? await grab(pick.cutout_url_base) : null;
    imageUrl = await up(`base.${a.ext}`, a.buf, a.type);
    cutoutUrl = b ? await up(`base-cutout.${b.ext}`, b.buf, b.type) : null;
    kb = `base ${(a.buf.length / 1024).toFixed(0)} Ko (${a.type}), ${b ? `détourage ${(b.buf.length / 1024).toFixed(0)} Ko (${b.type})` : 'sans détourage'} [réel]`;
  } else {
    imageUrl = await up('base.webp', base);
    cutoutUrl = await up('base-cutout.webp', cut);
    kb = `base ${(base.length / 1024).toFixed(0)} Ko, détourage ${(cut.length / 1024).toFixed(0)} Ko`;
  }
  const dropArt = c.status === 'HAND' && pending < pendingN;
  if (dropArt) pending++;
  const patch = dropArt ? { image_url_base: null, cutout_url_base: null } : { image_url_base: imageUrl, cutout_url_base: cutoutUrl };
  const { error: e2, count } = await admin.from('cards').update(patch, { count: 'exact' }).eq('id', c.id);
  if (e2 || !count) throw new Error(`update ${c.id}: ${e2?.message ?? '0 ligne'}`);
  console.log(c.status.padEnd(8), c.name_base.padEnd(12), kb, dropArt ? '(sans illustration)' : '');
}
