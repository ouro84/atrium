import { describe, it, expect } from 'vitest';
import { layerBudget, meanAbsDiff, median, parseArgs } from './idle-metrics.mjs';

// Fonctions pures de l'outil de mesure d'idle (scripts/salles/measure-idle.mjs, PR 0a).

describe('meanAbsDiff', () => {
  it('moyenne des écarts absolus, échelle 0-255', () => {
    expect(meanAbsDiff(Uint8Array.of(0, 10, 255), Uint8Array.of(10, 10, 0))).toBe(265 / 3);
  });
  it('lève si les longueurs diffèrent', () => {
    expect(() => meanAbsDiff(Uint8Array.of(0, 1), Uint8Array.of(0))).toThrow();
  });
});

describe('median', () => {
  it('impair : valeur du milieu', () => expect(median([3, 1, 2])).toBe(2));
  it('pair : moyenne des deux du milieu', () => expect(median([1, 2, 3, 10])).toBe(2.5));
  it('ne modifie pas le tableau', () => {
    const xs = [3, 1, 2];
    median(xs);
    expect(xs).toEqual([3, 1, 2]);
  });
  it('lève sur un tableau vide', () => expect(() => median([])).toThrow());
});

describe('layerBudget', () => {
  it('3 couches sur téléphone, 6 sur bureau (spec §3)', () => {
    expect(layerBudget('mob')).toBe(3);
    expect(layerBudget('desk')).toBe(6);
  });
});

describe('parseArgs', () => {
  it('défauts', () => {
    expect(parseArgs([])).toEqual({
      base: 'http://localhost:3000',
      pages: ['/exposition', '/reserve', '/pantheon', '/profil', '/login'],
      viewports: ['mob', 'desk'],
      themes: ['light', 'dark'],
      auth: 'e2e/.auth/user.json',
    });
  });
  it('options : pages (chemins et URL complètes intactes), viewport, thème, sans session', () => {
    const a = parseArgs(['--pages', '/reserve,file:///x/entree.html?theme=dark', '--vp', 'mob', '--theme', 'dark', '--no-auth']);
    expect(a.pages).toEqual(['/reserve', 'file:///x/entree.html?theme=dark']);
    expect(a.viewports).toEqual(['mob']);
    expect(a.themes).toEqual(['dark']);
    expect(a.auth).toBeNull();
  });
  it('--base et --auth', () => {
    const a = parseArgs(['--base', 'https://preview.example', '--auth', 'tmp/state.json']);
    expect(a.base).toBe('https://preview.example');
    expect(a.auth).toBe('tmp/state.json');
  });
  it('viewport inconnu : lève', () => expect(() => parseArgs(['--vp', 'tablette'])).toThrow());
  it('thème inconnu : lève', () => expect(() => parseArgs(['--theme', 'sepia'])).toThrow());
  it('option inconnue ou valeur manquante : lève', () => {
    expect(() => parseArgs(['--frobnicate'])).toThrow();
    expect(() => parseArgs(['--pages'])).toThrow();
  });
});
