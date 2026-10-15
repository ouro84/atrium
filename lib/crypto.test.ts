import { describe, it, expect, afterEach } from 'vitest';
import { randomBytes } from 'node:crypto';
import { decryptSecret, encryptSecret, loadEncryptionKey } from './crypto';

const KEY = randomBytes(32);
const ORIGINAL_ENV = process.env.DODOJO_TOKEN_ENC_KEY;

afterEach(() => {
  process.env.DODOJO_TOKEN_ENC_KEY = ORIGINAL_ENV;
});

describe('encryptSecret / decryptSecret', () => {
  it('aller-retour, y compris chaîne vide et accents', () => {
    for (const plain of ['token-abc', '', 'éàü — ✓']) {
      expect(decryptSecret(encryptSecret(plain, KEY), KEY)).toBe(plain);
    }
  });

  it('IV aléatoire : deux chiffrements du même texte diffèrent', () => {
    expect(encryptSecret('same', KEY)).not.toBe(encryptSecret('same', KEY));
  });

  it('format versionné v1 en 4 parties', () => {
    expect(encryptSecret('x', KEY).split('.')).toHaveLength(4);
    expect(encryptSecret('x', KEY).startsWith('v1.')).toBe(true);
  });

  it('chiffré altéré → lève', () => {
    const [v, iv, ct, tag] = encryptSecret('secret', KEY).split('.');
    const flipped = Buffer.from(ct, 'base64url');
    flipped[0] ^= 1;
    expect(() => decryptSecret([v, iv, flipped.toString('base64url'), tag].join('.'), KEY)).toThrow();
  });

  it('tag tronqué → lève (pas de tag court accepté)', () => {
    const [v, iv, ct, tag] = encryptSecret('secret', KEY).split('.');
    const short = Buffer.from(tag, 'base64url').subarray(0, 4).toString('base64url');
    expect(() => decryptSecret([v, iv, ct, short].join('.'), KEY)).toThrow();
  });

  it('mauvaise clé → lève', () => {
    expect(() => decryptSecret(encryptSecret('secret', KEY), randomBytes(32))).toThrow();
  });

  it('format inconnu → lève', () => {
    expect(() => decryptSecret('v2.a.b.c', KEY)).toThrow('Format chiffré inconnu');
    expect(() => decryptSecret('plain-token', KEY)).toThrow('Format chiffré inconnu');
  });

  it('clé lue depuis DODOJO_TOKEN_ENC_KEY par défaut', () => {
    process.env.DODOJO_TOKEN_ENC_KEY = KEY.toString('base64');
    expect(decryptSecret(encryptSecret('env'))).toBe('env');
  });
});

describe('loadEncryptionKey', () => {
  it('absente → lève', () => {
    expect(() => loadEncryptionKey('')).toThrow('DODOJO_TOKEN_ENC_KEY manquante');
  });

  it('longueur ≠ 32 octets → lève', () => {
    expect(() => loadEncryptionKey(randomBytes(16).toString('base64'))).toThrow('32 octets');
  });

  it('32 octets base64 → Buffer de 32 octets', () => {
    expect(loadEncryptionKey(KEY.toString('base64'))).toHaveLength(32);
  });
});
