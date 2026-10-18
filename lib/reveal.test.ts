// lib/reveal.test.ts
// Logique pure du reveal de l'Atelier (issue #194, PR a) : phases, effet
// d'Échap selon la phase, images à précharger avant le dévoilement.

import { describe, it, expect } from 'vitest';
import {
  escapeAction,
  revealArtUrls,
  revealReducer,
  REVEAL_ART_TIMEOUT_MS,
  type RevealEvent,
  type RevealPhase,
} from './reveal';
import { decorUrlFor } from './card-decor';

describe('revealReducer', () => {
  it.each([
    ['waiting', 'ready', 'unveiling'],
    ['waiting', 'unveilEnd', 'waiting'],
    ['waiting', 'skipToEnd', 'waiting'],
    ['unveiling', 'unveilEnd', 'revealed'],
    ['unveiling', 'skipToEnd', 'revealed'],
    ['unveiling', 'ready', 'unveiling'],
    ['revealed', 'ready', 'revealed'],
    ['revealed', 'unveilEnd', 'revealed'],
    ['revealed', 'skipToEnd', 'revealed'],
  ])('%s + %s → %s', (from, event, to) => {
    expect(revealReducer(from as RevealPhase, event as RevealEvent)).toBe(to);
  });
});

describe('escapeAction', () => {
  it('attente sans résultat → none (rien vers quoi naviguer)', () => {
    expect(escapeAction('waiting', false)).toBe('none');
  });
  it('attente avec résultat → skip (même effet que « Passer »)', () => {
    expect(escapeAction('waiting', true)).toBe('skip');
  });
  it('dévoilement → toEnd (saut à l’état final)', () => {
    expect(escapeAction('unveiling', true)).toBe('toEnd');
  });
  it('état final → continue', () => {
    expect(escapeAction('revealed', true)).toBe('continue');
  });
});

describe('revealArtUrls', () => {
  it('détourage → [détourage, décor de type, illustration brute] (repli de CardBase préchargé aussi)', () => {
    expect(
      revealArtUrls({ id: 'c1', type: 'FIRE', image_url_base: 'i.png', cutout_url_base: 'c.webp' })
    ).toEqual(['c.webp', decorUrlFor({ id: 'c1', type: 'FIRE' }), 'i.png']);
  });
  it('illustration brute seule → [image]', () => {
    expect(
      revealArtUrls({ id: 'c1', type: 'FIRE', image_url_base: 'i.png', cutout_url_base: null })
    ).toEqual(['i.png']);
  });
  it('aucune illustration → []', () => {
    expect(
      revealArtUrls({ id: 'c1', type: 'FIRE', image_url_base: null, cutout_url_base: null })
    ).toEqual([]);
  });
});

describe('REVEAL_ART_TIMEOUT_MS', () => {
  it('vaut 45 s (plafond d’attente de l’illustration, compté depuis le cardId)', () => {
    expect(REVEAL_ART_TIMEOUT_MS).toBe(45_000);
  });
});
