// lib/journal.test.ts
// Journal photo (RG-23, issue #161) — helpers purs.
import { describe, it, expect } from 'vitest';
import {
  MAX_PHOTOS, CAPTION_MAX, JOURNAL_MESSAGES, splitSelection, quotaIgnoredMessage, failedUploadsMessage,
  photoPath, cardFolder, normalizeCaption, fitWithin, countPhotosByCard, deleteCardDescription, formatAddedOn, formatDay,
  isDefinitiveRefusal, signedUrlsMayHaveExpired, SIGNED_URL_TTL_S, URL_EXPIRY_MARGIN_MS,
} from './journal';

describe('splitSelection — quota de 12 (RG-23)', () => {
  it('journal vide, 3 choisies → 3 acceptées', () => {
    expect(splitSelection(3, 0)).toEqual({ accepted: 3, ignored: 0 });
  });
  it('10 en place, 5 choisies → 2 acceptées, 3 ignorées', () => {
    expect(splitSelection(5, 10)).toEqual({ accepted: 2, ignored: 3 });
  });
  it('journal plein → tout est ignoré', () => {
    expect(splitSelection(4, MAX_PHOTOS)).toEqual({ accepted: 0, ignored: 4 });
  });
  it('compte courant au-delà du quota → jamais de valeur négative', () => {
    expect(splitSelection(2, 14)).toEqual({ accepted: 0, ignored: 2 });
  });
});

describe('textes', () => {
  it('quota dépassé', () => {
    expect(quotaIgnoredMessage(3)).toBe('12 photos max — 3 ignorées');
  });
  it('envois en échec', () => {
    expect(failedUploadsMessage(2)).toBe('2 photo(s) non envoyée(s).');
  });
  it('journal vide et format illisible', () => {
    expect(JOURNAL_MESSAGES.empty).toBe("Aucune photo. Garde une trace de l'avancement.");
    expect(JOURNAL_MESSAGES.unsupportedFormat).toBe('Format non pris en charge — utilise JPEG, PNG ou WebP.');
  });
});

describe('chemins Storage', () => {
  it('dossier {user}/{card}', () => {
    expect(cardFolder('u1', 'c1')).toBe('u1/c1');
  });
  it('webp → .webp, jpeg → .jpg', () => {
    expect(photoPath('u1', 'c1', 'p1', 'webp')).toBe('u1/c1/p1.webp');
    expect(photoPath('u1', 'c1', 'p1', 'jpeg')).toBe('u1/c1/p1.jpg');
  });
});

describe('normalizeCaption', () => {
  it('rogne les espaces', () => {
    expect(normalizeCaption('  Mur porteur  ')).toEqual({ caption: 'Mur porteur' });
  });
  it('vide ou blanc → null (légende optionnelle)', () => {
    expect(normalizeCaption('   ')).toEqual({ caption: null });
  });
  it('280 caractères → accepté', () => {
    expect(normalizeCaption('a'.repeat(CAPTION_MAX))).toEqual({ caption: 'a'.repeat(CAPTION_MAX) });
  });
  it('281 caractères → refusé', () => {
    expect(normalizeCaption('a'.repeat(CAPTION_MAX + 1))).toEqual({ error: JOURNAL_MESSAGES.captionTooLong });
  });
  it('compte les caractères comme Postgres char_length (un emoji = 1)', () => {
    expect(normalizeCaption('🪵'.repeat(CAPTION_MAX))).toEqual({ caption: '🪵'.repeat(CAPTION_MAX) });
  });
});

describe('fitWithin — 1600 px sur le grand côté', () => {
  it('paysage 4000×3000 → 1600×1200', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
  });
  it('portrait 3000×4000 → 1200×1600', () => {
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 });
  });
  it('déjà plus petite → inchangée (jamais agrandie)', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
  it('panorama extrême → jamais 0 px', () => {
    expect(fitWithin(20000, 5)).toEqual({ width: 1600, height: 1 });
  });
});

describe('countPhotosByCard', () => {
  it('compte par carte', () => {
    expect(countPhotosByCard([{ card_id: 'a' }, { card_id: 'b' }, { card_id: 'a' }])).toEqual({ a: 2, b: 1 });
  });
  it('aucune ligne → map vide', () => {
    expect(countPhotosByCard([])).toEqual({});
  });
});

describe('deleteCardDescription — confirmation de suppression de carte', () => {
  it('sans photo → texte d’origine', () => {
    expect(deleteCardDescription(0)).toBe('Cette action est définitive. La carte et sa progression seront perdues.');
  });
  it('1 photo → singulier', () => {
    expect(deleteCardDescription(1)).toBe(
      'Cette action est définitive. La carte et sa progression seront perdues, ainsi que sa photo du journal.'
    );
  });
  it('n photos → « ainsi que ses n photos du journal. »', () => {
    expect(deleteCardDescription(4)).toBe(
      'Cette action est définitive. La carte et sa progression seront perdues, ainsi que ses 4 photos du journal.'
    );
  });
});

describe('formatAddedOn — date d’ajout (pas la date de prise de vue)', () => {
  it('date ISO → « Ajoutée le 13 octobre 2026 » (heure de Paris)', () => {
    expect(formatAddedOn('2026-10-13T10:00:00Z')).toBe('Ajoutée le 13 octobre 2026');
  });
  it('minuit UTC passé à Paris → jour de Paris', () => {
    expect(formatAddedOn('2026-10-13T22:30:00Z')).toBe('Ajoutée le 14 octobre 2026');
  });
  it('date illisible → chaîne vide', () => {
    expect(formatAddedOn('pas une date')).toBe('');
  });
});

describe('formatDay — jour seul (vignettes du journal, #195)', () => {
  it('date ISO → « 1 octobre 2026 » (heure de Paris)', () => {
    expect(formatDay('2026-10-01T10:00:00Z')).toBe('1 octobre 2026');
  });
  it('date illisible → chaîne vide', () => {
    expect(formatDay('pas une date')).toBe('');
  });
});

describe('isDefinitiveRefusal', () => {
  it('quota, carte gelée, carte introuvable, entrée invalide → définitif', () => {
    for (const m of [JOURNAL_MESSAGES.quota, JOURNAL_MESSAGES.frozen, JOURNAL_MESSAGES.notFound, JOURNAL_MESSAGES.invalid]) {
      expect(isDefinitiveRefusal(m)).toBe(true);
    }
  });
  it('base, stockage, réseau ou code interne → passager', () => {
    for (const m of [JOURNAL_MESSAGES.db, JOURNAL_MESSAGES.storage, 'network', 'compression', 'Non authentifié']) {
      expect(isDefinitiveRefusal(m)).toBe(false);
    }
  });
});

describe('signedUrlsMayHaveExpired', () => {
  const t0 = 1_000_000;
  it('chargées il y a 10 min → non', () => {
    expect(signedUrlsMayHaveExpired(t0, t0 + 10 * 60_000)).toBe(false);
  });
  it('exactement TTL − marge → oui', () => {
    expect(signedUrlsMayHaveExpired(t0, t0 + SIGNED_URL_TTL_S * 1000 - URL_EXPIRY_MARGIN_MS)).toBe(true);
  });
  it('une minute avant ce seuil → non', () => {
    expect(signedUrlsMayHaveExpired(t0, t0 + SIGNED_URL_TTL_S * 1000 - URL_EXPIRY_MARGIN_MS - 60_000)).toBe(false);
  });
});
