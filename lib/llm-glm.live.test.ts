// lib/llm-glm.live.test.ts
// Check du VRAI appel GLM (z.ai, endpoint général, modèle gratuit) — les
// autres tests moquent fetch. Auto-skip sans GLM_API_KEY (CI, dev sans clé).
//   npm run check:glm                     (lit .env.local, cascade GLM complète)
//   GLM_MODEL=glm-4.7-flash npm run check:glm
import { describe, it, expect } from 'vitest';
import { generateCard } from './llm';
import { validateGeneratedCard } from './llm-card';
import { resolveCreatureDesign } from '@/lib/creature-design';

const RUN = !!process.env.GLM_API_KEY;

describe.skipIf(!RUN)('generateCard — appel GLM réel (check pré-déploiement)', () => {
  it('génère une carte valide avec ses 3 stades', async () => {
    const ids = process.env.GLM_MODEL ? [process.env.GLM_MODEL] : ['glm-4.7-flash', 'glm-4.5-flash'];
    console.log(`[check:glm] modèle(s) : ${ids.join(' → ')}`);
    const design = resolveCreatureDesign({ title: 'Étagère murale en chêne', element: 'EARTH' });
    const card = await generateCard('Étagère murale en chêne', 'Bricolage', 'EARTH', design, undefined, {
      models: ids.map(id => ({ provider: 'glm' as const, id })),
    });
    expect(validateGeneratedCard(card)).toBe(true);
    expect(card.card.name_nv2.length).toBeGreaterThan(0);
  }, 280_000);
});
