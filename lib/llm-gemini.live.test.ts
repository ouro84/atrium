// lib/llm-gemini.live.test.ts
// Check "smoke" du VRAI appel Gemini — la seule chose qui aurait attrapé le
// 429/limit:0 de gemini-2.0-flash (les autres tests moquent le SDK).
//
// Auto-skip si GEMINI_API_KEY absente → inerte dans le job CI `test` (pas de
// clé) et en dev sans clé. À lancer AVANT un déploiement quand on touche au
// modèle / à la génération :
//   npm run check:gemini   (lit .env.local)
// (ou GEMINI_MODEL=gemini-2.5-flash-lite npm run check:gemini)
//
// Volontairement PAS une gate PR : l'API réelle est flaky et le free tier est
// minuscule (~20 req/jour). La détection continue automatique reste le smoke
// prod (`smoke.yml` : cron + post-déploiement).

import { describe, it, expect } from 'vitest';
import { generateCard, resolveCascade } from './llm';
import { validateGeneratedCard } from './llm-card';
import { resolveCreatureDesign } from '@/lib/creature-design';

const RUN = !!process.env.GEMINI_API_KEY;

describe.skipIf(!RUN)('generateCard — appel Gemini réel (check pré-déploiement)', () => {
  it(
    'génère une carte valide via la cascade Gemini par défaut (gemini-3.6-flash en tête)',
    async () => {
      const model = process.env.GEMINI_MODEL ?? process.env.GEMINI_MODELS ?? 'cascade Gemini par défaut (gemini-3.6-flash en tête)';
      console.log(`[check:gemini] modèle(s) testé(s) : ${model}`);

      const design = resolveCreatureDesign({ title: 'Étagère murale en chêne', element: 'EARTH' });
      const card = await generateCard('Étagère murale en chêne', 'Bricolage', 'EARTH', design, undefined, {
        models: resolveCascade().filter(m => m.provider === 'gemini'),
      });

      // Doit passer la même validation que la route de prod avant insert.
      expect(validateGeneratedCard(card)).toBe(true);
      expect(card.quests.length).toBeGreaterThanOrEqual(3);
      expect(card.quests.length).toBeLessThanOrEqual(15);
      expect(card.materials.length).toBeGreaterThanOrEqual(1);
    },
    // Génération réelle : la cascade peut enchaîner plusieurs modèles, dont
    // certains « thinking » plus lents. Marge large (prod Vercel = 300s).
    280_000
  );
});
