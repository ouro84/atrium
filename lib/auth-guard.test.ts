import { describe, it, expect } from 'vitest';
import { guardDecision, isPublicPath } from '@/lib/auth-guard';

describe('isPublicPath', () => {
  it('login et reset sont publics', () => {
    expect(isPublicPath('/login')).toBe(true);
    expect(isPublicPath('/reset-password')).toBe(true);
    expect(isPublicPath('/auth/confirm')).toBe(true);
  });
  it('manifeste PWA et service worker sont publics (issue #68)', () => {
    expect(isPublicPath('/manifest.webmanifest')).toBe(true);
    expect(isPublicPath('/sw.js')).toBe(true);
  });
  it('le worker de navigation Serwist (swe-worker-<hash>.js) est public : sans session, un 302 vers /login lui ferait renvoyer du HTML', () => {
    expect(isPublicPath('/swe-worker-f61931bc2770d10b.js')).toBe(true);
    expect(isPublicPath('/swe-worker-abc.js/extra')).toBe(false);
    expect(isPublicPath('/swe-worker-abc.json')).toBe(false);
    expect(isPublicPath('/swe-worker-.js')).toBe(false);
  });
  it('la page offline est publique (issue #68) — précachée par le SW avant connexion', () => {
    expect(isPublicPath('/offline')).toBe(true);
  });
  it('les routes protégées ne sont pas publiques', () => {
    expect(isPublicPath('/exposition')).toBe(false);
    expect(isPublicPath('/reserve')).toBe(false);
  });
  it('ne matche pas un préfixe partiel trompeur', () => {
    expect(isPublicPath('/loginhack')).toBe(false);
  });
});

describe('guardDecision', () => {
  it('utilisateur connecté → toujours allow', () => {
    expect(guardDecision('/exposition', true)).toBe('allow');
    expect(guardDecision('/api/generate', true)).toBe('allow');
  });
  it('non connecté sur route publique → allow', () => {
    expect(guardDecision('/login', false)).toBe('allow');
  });
  it('non connecté sur /api → unauthorized (401, pas de redirect)', () => {
    expect(guardDecision('/api/generate', false)).toBe('unauthorized');
  });
  it('cron Dodojo non connecté → allow (protégé par CRON_SECRET dans la route)', () => {
    expect(guardDecision('/api/cron/dodojo-sync', false)).toBe('allow');
  });
  it('autre route cron non connecté → unauthorized', () => {
    expect(guardDecision('/api/cron/autre', false)).toBe('unauthorized');
  });
  it('non connecté sur route protégée → redirect-login', () => {
    expect(guardDecision('/exposition', false)).toBe('redirect-login');
    expect(guardDecision('/reserve', false)).toBe('redirect-login');
    expect(guardDecision('/pantheon', false)).toBe('redirect-login');
    expect(guardDecision('/atelier', false)).toBe('redirect-login');
  });
});

// P2 — cas limites de routage (U-16). Tests de caractérisation : la garde
// est exacte sur le pathname (le middleware ne passe jamais de query string)
// et sensible à la casse.
describe('isPublicPath — cas limites (U-16)', () => {
  it('racine "/" n’est pas publique', () => {
    expect(isPublicPath('/')).toBe(false);
  });
  it('"/auth" exact et "/auth/" sont publics ; "/authhack" ne l’est pas', () => {
    expect(isPublicPath('/auth')).toBe(true);
    expect(isPublicPath('/auth/')).toBe(true);
    expect(isPublicPath('/authhack')).toBe(false);
  });
  it('"/api" n’est pas public', () => {
    expect(isPublicPath('/api')).toBe(false);
  });
  it('la query string casse le match exact (le middleware passe le pathname seul)', () => {
    expect(isPublicPath('/login?next=/x')).toBe(false);
  });
});

describe('guardDecision — cas limites (U-16)', () => {
  it('racine "/" non connecté → redirect-login', () => {
    expect(guardDecision('/', false)).toBe('redirect-login');
  });
  it('"/api" exact non connecté → unauthorized', () => {
    expect(guardDecision('/api', false)).toBe('unauthorized');
  });
  it('sensible à la casse : "/API/generate" → redirect-login (pas unauthorized)', () => {
    expect(guardDecision('/API/generate', false)).toBe('redirect-login');
  });
  it('sensible à la casse : "/Login" → redirect-login (pas allow)', () => {
    expect(guardDecision('/Login', false)).toBe('redirect-login');
  });
  it('connecté → allow même sur cas limites', () => {
    expect(guardDecision('/', true)).toBe('allow');
    expect(guardDecision('/API/generate', true)).toBe('allow');
  });
});
