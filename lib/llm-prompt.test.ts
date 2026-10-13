// lib/llm-prompt.test.ts
import { describe, it, expect } from 'vitest';
import { buildPrompt, buildStagePrompt } from './llm-prompt';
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

describe('buildPrompt — 3 stades systématiques (#150)', () => {
  const prompt = buildPrompt('Étagère', 'Bricolage', 'EARTH', DESIGN);

  it('demande toujours les 3 stades, quel que soit le nombre de quêtes', () => {
    expect(prompt).toMatch(/TOUJOURS les 3 stades/);
  });

  it('ne mentionne plus aucune règle d’omission par palier', () => {
    expect(prompt).not.toMatch(/omets/i);
  });
});

describe('buildStagePrompt (#150, RG-20)', () => {
  const req = {
    stage: 'nv2' as const, title: 'Étagère', category: 'Bricolage', element: 'EARTH' as const,
    design: DESIGN, creatureIdentity: 'stocky oak-bark badger with a moss crest',
    previous: { name: 'Écorchêne', lore: 'Un blaireau d’écorce.' },
  };
  const prompt = buildStagePrompt(req);
  it('cite l’identité de la créature et le stade précédent', () => {
    expect(prompt).toContain(req.creatureIdentity);
    expect(prompt).toContain('Écorchêne');
  });
  it('vise le bon stade et impose le français hors image_prompt', () => {
    expect(prompt).toMatch(/Niveau 2/);
    expect(prompt).toMatch(/FRANÇAIS/);
  });
  it('interdit de répéter l’identité dans image_prompt', () => {
    expect(prompt).toMatch(/Ne répète pas l'identité/);
  });
  it.each([null, '', '   '])('identité absente (%j) → aucune ligne d’identité, image_prompt décrit la créature entière', identity => {
    const p = buildStagePrompt({ ...req, creatureIdentity: identity });
    expect(p).not.toMatch(/identité invariante/);
    expect(p).not.toMatch(/""/);
    expect(p).not.toMatch(/Ne répète pas l'identité/);
    expect(p).toMatch(/décrivant la créature à ce stade/);
  });
});
