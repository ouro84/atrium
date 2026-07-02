import { describe, it, expect } from 'vitest';
import { guardDecision, isPublicPath } from '@/lib/auth-guard';

describe('isPublicPath', () => {
  it('login et reset sont publics', () => {
    expect(isPublicPath('/login')).toBe(true);
    expect(isPublicPath('/reset-password')).toBe(true);
    expect(isPublicPath('/auth/confirm')).toBe(true);
  });
  it('les routes protégées ne sont pas publiques', () => {
    expect(isPublicPath('/hand')).toBe(false);
    expect(isPublicPath('/deck')).toBe(false);
  });
  it('ne matche pas un préfixe partiel trompeur', () => {
    expect(isPublicPath('/loginhack')).toBe(false);
  });
});

describe('guardDecision', () => {
  it('utilisateur connecté → toujours allow', () => {
    expect(guardDecision('/hand', true)).toBe('allow');
    expect(guardDecision('/api/generate', true)).toBe('allow');
  });
  it('non connecté sur route publique → allow', () => {
    expect(guardDecision('/login', false)).toBe('allow');
  });
  it('non connecté sur /api → unauthorized (401, pas de redirect)', () => {
    expect(guardDecision('/api/generate', false)).toBe('unauthorized');
  });
  it('non connecté sur route protégée → redirect-login', () => {
    expect(guardDecision('/hand', false)).toBe('redirect-login');
    expect(guardDecision('/deck', false)).toBe('redirect-login');
    expect(guardDecision('/pantheon', false)).toBe('redirect-login');
    expect(guardDecision('/lab', false)).toBe('redirect-login');
  });
});
