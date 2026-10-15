// lib/cron-auth.ts
// Garde des routes cron Vercel (ADR-09) : Vercel envoie
// `Authorization: Bearer <CRON_SECRET>`. Comparaison en temps constant sur les
// SHA-256 des deux chaînes (longueurs égales, aucune fuite de longueur).
// Secret absent ou vide → tout est refusé (fail-closed).

import { createHash, timingSafeEqual } from 'node:crypto';

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

export function isAuthorizedCron(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || !authorization) return false;
  return timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`));
}
