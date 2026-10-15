import { describe, it, expect } from 'vitest';
import { isAuthorizedCron } from './cron-auth';

describe('isAuthorizedCron', () => {
  it('Bearer + secret exact → autorisé', () => {
    expect(isAuthorizedCron('Bearer s3cret-value', 's3cret-value')).toBe(true);
  });
  it.each([
    ['en-tête absent', null, 's3cret-value'],
    ['secret faux', 'Bearer wrong', 's3cret-value'],
    ['préfixe absent', 's3cret-value', 's3cret-value'],
    ['casse du schéma', 'bearer s3cret-value', 's3cret-value'],
    ['secret non configuré', 'Bearer ', undefined],
    ['secret vide', 'Bearer ', ''],
  ])('%s → refusé', (_label, header, secret) => {
    expect(isAuthorizedCron(header, secret)).toBe(false);
  });
});
