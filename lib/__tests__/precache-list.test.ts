import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { offlinePublicFiles } from '../offline-precache';

// Liste blanche de précache de public/ (`PRECACHED_PUBLIC_FILES`, next.config.ts). Depuis la PR 4
// des salles (#197), la liste vit dans lib/offline-precache.ts (`offlinePublicFiles`) : le papier
// du billet et la lampe du vestibule. Chaque entrée est lue (empreinte) au chargement de la
// config : un fichier absent casserait `next build`. Le budget et la révision sont gardés par
// lib/offline-precache.test.ts.

const config = readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8');
const entries = offlinePublicFiles();

describe('précache : PRECACHED_PUBLIC_FILES', () => {
  it('next.config.ts nomme la liste et la tire de lib/offline-precache', () => {
    expect(config).toMatch(/const PRECACHED_PUBLIC_FILES\s*=\s*offlinePublicFiles\(\)/);
  });

  it('aucun fond d’atrium dans la liste blanche', () => {
    expect(entries.some(f => f.startsWith('atrium/'))).toBe(false);
  });

  it('chaque fichier listé existe dans public/ (sinon la lecture casse next build)', () => {
    for (const f of entries) expect(existsSync(join(process.cwd(), 'public', f)), f).toBe(true);
  });

  it('public/atrium/ n’existe plus', () => {
    expect(existsSync(join(process.cwd(), 'public', 'atrium'))).toBe(false);
  });
});
