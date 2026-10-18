// app/metadata.test.ts
// Titres de page (#187) : `template` racine « %s · Atrium » et un titre par route.
// Chaque page d'une route lit Supabase au rendu, pas à l'import : importer ses
// `metadata` est sans effet de bord.

import { describe, it, expect, vi } from 'vitest';
import type { Metadata } from 'next';

// `next/font/google` n'est appelable que par le compilateur de Next ; le layout
// racine l'appelle à l'import.
vi.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-variable' });
  return { Cinzel: font, Alegreya_Sans: font, Geist_Mono: font };
});

import { metadata as root } from './layout';
import { metadata as exposition } from './exposition/page';
import { metadata as reserve } from './reserve/page';
import { metadata as pantheon } from './pantheon/page';
import { metadata as atelier } from './atelier/page';
import { metadata as profil } from './profil/page';
import { metadata as offline } from './offline/page';
import { metadata as cardLab } from './dev/card-lab/page';
import { metadata as revealLab } from './dev/reveal-lab/page';
import { metadata as login } from './login/layout';
import { metadata as resetPassword } from './reset-password/layout';

describe('metadata — titres de page', () => {
  it('racine : titre par défaut « Atrium » et template « %s · Atrium »', () => {
    expect(root.title).toEqual({ default: 'Atrium', template: '%s · Atrium' });
    expect(root.appleWebApp).toMatchObject({ title: 'Atrium' });
  });

  it.each<[string, Metadata, string]>([
    ['exposition', exposition, 'Exposition'],
    ['reserve', reserve, 'Réserve'],
    ['pantheon', pantheon, 'Panthéon'],
    ['atelier', atelier, 'Atelier'],
    ['profil', profil, 'Profil'],
    ['offline', offline, 'Hors ligne'],
    ['dev/card-lab', cardLab, 'Card Lab'],
    ['dev/reveal-lab', revealLab, 'Reveal Lab'],
    ['login', login, 'Connexion'],
    ['reset-password', resetPassword, 'Nouveau mot de passe'],
  ])('%s → « %s »', (_route, metadata, title) => {
    expect(metadata.title).toBe(title);
  });
});
