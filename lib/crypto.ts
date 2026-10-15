// lib/crypto.ts
// Chiffrement applicatif AES-256-GCM des secrets stockés en base (tokens
// Dodojo, ADR-09 / RG-25). Module serveur uniquement : jamais importé par un
// Client Component (la clé ne doit pas atteindre le navigateur).
// Format : v1.<iv>.<ciphertext>.<tag>, en base64url. L'IV est aléatoire : deux
// chiffrements du même texte diffèrent, ce qui permet d'utiliser le chiffré
// comme numéro de version (refresh concurrent, lib/dodojo/connection.ts).

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

export function loadEncryptionKey(raw: string | undefined = process.env.DODOJO_TOKEN_ENC_KEY): Buffer {
  if (!raw) throw new Error('DODOJO_TOKEN_ENC_KEY manquante');
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new Error('DODOJO_TOKEN_ENC_KEY doit faire 32 octets (base64)');
  return key;
}

export function encryptSecret(plain: string, key: Buffer = loadEncryptionKey()): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [VERSION, iv, ciphertext, cipher.getAuthTag()]
    .map(part => (typeof part === 'string' ? part : part.toString('base64url')))
    .join('.');
}

export function decryptSecret(payload: string, key: Buffer = loadEncryptionKey()): string {
  const parts = payload.split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) throw new Error('Format chiffré inconnu');
  const [, iv, ciphertext, tag] = parts.map(part => Buffer.from(part, 'base64url'));
  if (tag.length !== TAG_BYTES) throw new Error('Tag d’authentification invalide');
  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}
