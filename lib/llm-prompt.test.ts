// lib/llm-prompt.test.ts
import { describe, it, expect } from 'vitest';
import { buildPrompt } from './llm-prompt';
import { CREATURE_ARCHETYPES, resolveCreatureDesign } from '@/lib/creature-design';

const DESIGN_XY = resolveCreatureDesign({ title: 'X', element: 'FIRE' });
const DESIGN_ETAGERE_EPICES = resolveCreatureDesign({ title: 'Etagère à épices', element: 'FIRE' });
const DESIGN_ETAGERE = resolveCreatureDesign({ title: 'Etagère', element: 'FIRE' });

describe('buildPrompt (steps hint — issue #23)', () => {
  it('mentionne toujours la décomposition en sous-étapes (steps)', () => {
    expect(buildPrompt('X', 'Y', 'FIRE', DESIGN_XY)).toContain('steps');
  });
});

describe('buildPrompt (qualité créative & calibration — issue #21)', () => {
  it('donne des ancres concrètes de calibration de rareté (RG-04a)', () => {
    const p = buildPrompt('Etagère à épices', 'Bricolage', 'FIRE', DESIGN_ETAGERE_EPICES);
    expect(p).toContain('changer une ampoule');
    expect(p).toContain("poser de l'enduit");
  });

  it('rappelle que la granularité des quêtes est indépendante de la rareté (RG-04b)', () => {
    const p = buildPrompt('Etagère à épices', 'Bricolage', 'FIRE', DESIGN_ETAGERE_EPICES);
    expect(p).toContain('INDÉPENDAMMENT de la rareté');
  });

  it('interdit les noms génériques sans lien avec le projet', () => {
    const p = buildPrompt('Etagère à épices', 'Bricolage', 'FIRE', DESIGN_ETAGERE_EPICES);
    expect(p).toContain('noms génériques passe-partout');
  });

  it("demande d'omettre nv1/nv2 si < 4 quêtes, jamais null (fix mismatch schéma)", () => {
    const p = buildPrompt('Etagère à épices', 'Bricolage', 'FIRE', DESIGN_ETAGERE_EPICES);
    expect(p).toContain('omets name_nv1');
    expect(p.toLowerCase()).not.toContain('null');
  });
});

describe('buildPrompt (seuil d\'omission nv2 distinct de nv1 — issue #89)', () => {
  // nv1 se débloque à 4 quêtes cochées, nv2 à 10 (lib/card-evolution.ts,
  // STAGE_UNLOCK_THRESHOLDS) : un projet de 4-9 quêtes au total ne pourra
  // JAMAIS débloquer nv2 (le nombre de quêtes complétées est borné par le
  // nombre de quêtes total). Avant le fix, le prompt n'omettait name_nv2/
  // lore_nv2/image_prompt_nv2 que sous 4 quêtes (même seuil que nv1) —
  // gaspillant tokens + génération d'image pour un stade inatteignable sur
  // tout projet de 4 à 9 quêtes.
  it('donne un seuil d\'omission de nv2 différent (10) de celui de nv1 (4)', () => {
    const p = buildPrompt('Etagère à épices', 'Bricolage', 'FIRE', DESIGN_ETAGERE_EPICES);
    expect(p).toContain('omets name_nv2/lore_nv2');
    // Les deux seuils numériques doivent apparaître, et être différents.
    expect(p).toMatch(/\b4\b/);
    expect(p).toMatch(/\b10\b/);
  });

  it('précise que les prompts d\'image suivent la même règle par palier que les noms/lores', () => {
    const p = buildPrompt('Etagère à épices', 'Bricolage', 'FIRE', DESIGN_ETAGERE_EPICES);
    expect(p).toContain('même règle d\'omission par palier');
  });
});

describe('buildPrompt (hints — issue #20)', () => {
  it('inclut le commentaire quand fourni', () => {
    const p = buildPrompt('Etagère', 'Bricolage', 'FIRE', DESIGN_ETAGERE, { comment: 'cuisine 12m²' });
    expect(p).toContain('cuisine 12m²');
  });

  it('inclut le hint de rareté quand fournie', () => {
    expect(buildPrompt('X', 'Y', 'FIRE', DESIGN_XY, { rarity: 'UR' })).toContain('UR');
  });

  it('inclut le hint de durée quand fournie', () => {
    expect(buildPrompt('X', 'Y', 'FIRE', DESIGN_XY, { durationHours: 5 })).toContain('5 h');
  });

  it('aucun bloc contraintes sans opts', () => {
    expect(buildPrompt('X', 'Y', 'FIRE', DESIGN_XY)).not.toContain('Contraintes utilisateur');
  });

  it('ignore un commentaire vide/espaces', () => {
    expect(buildPrompt('X', 'Y', 'FIRE', DESIGN_XY, { comment: '   ' })).not.toContain('Contraintes utilisateur');
  });
});

describe('buildPrompt (calibrage des paliers de quêtes — issue #108)', () => {
  it('donne des paliers de granularité explicites (simple/modéré/complexe)', () => {
    const p = buildPrompt('Etagère à épices', 'Bricolage', 'FIRE', DESIGN_ETAGERE_EPICES);
    expect(p).toContain('3 à 5 quêtes');
    expect(p).toContain('6 à 9');
    expect(p).toContain('10 à 15');
  });

  it('demande explicitement le nombre minimal de quêtes (anti-remplissage)', () => {
    const p = buildPrompt('Etagère à épices', 'Bricolage', 'FIRE', DESIGN_ETAGERE_EPICES);
    expect(p).toContain('nombre MINIMAL de quêtes');
  });

  it('ne touche pas au rappel d\'indépendance rareté/granularité (RG-04b, non-régression)', () => {
    const p = buildPrompt('Etagère à épices', 'Bricolage', 'FIRE', DESIGN_ETAGERE_EPICES);
    expect(p).toContain('INDÉPENDAMMENT de la rareté');
  });
});

const DESIGN = resolveCreatureDesign({ title: 'Refaire le garage', element: 'EARTH' });

describe('buildPrompt — charte de design', () => {
  it('U-142-24 : n’expose que les 3 archétypes de la case résolue', () => {
    const prompt = buildPrompt('Refaire le garage', 'Bricolage', 'EARTH', DESIGN);
    for (const archetype of DESIGN.archetypes) {
      expect(prompt).toContain(archetype);
    }
    const otherFamilies = (['animal-reel', 'animal-fantastique', 'objet-mecanique', 'mineral-elemental'] as const)
      .filter(f => f !== DESIGN.family);
    for (const family of otherFamilies) {
      for (const archetype of CREATURE_ARCHETYPES.EARTH[family]) {
        expect(prompt).not.toContain(archetype);
      }
    }
  });

  it('U-142-25 : demande creature_identity et interdit de la répéter par stade', () => {
    const prompt = buildPrompt('Refaire le garage', 'Bricolage', 'EARTH', DESIGN);
    expect(prompt).toContain('creature_identity');
    expect(prompt).toContain('UNE SEULE FOIS');
  });

  it('U-142-26 : ne demande plus aucune indication de rendu au LLM', () => {
    const prompt = buildPrompt('Refaire le garage', 'Bricolage', 'EARTH', DESIGN);
    expect(prompt).not.toMatch(/dynamic pose|vibrant|dramatic lighting/i);
  });

  it('U-142-27 : conserve les hints de forçage rareté/durée/commentaire (#20)', () => {
    const prompt = buildPrompt('Refaire le garage', 'Bricolage', 'EARTH', DESIGN, {
      rarity: 'UR',
      durationHours: 3,
      comment: 'prévoir un échafaudage',
    });
    expect(prompt).toContain('IMPOSE la rareté UR');
    expect(prompt).toContain('3 h');
    expect(prompt).toContain('échafaudage');
  });
});
