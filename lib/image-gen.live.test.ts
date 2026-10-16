// lib/image-gen.live.test.ts
// Check "smoke" du VRAI appel à la cascade d'images — la seule chose qui
// aurait attrapé un contrat API erroné (contrat réel des fournisseurs,
// forme exacte de la réponse Cloudflare) : les autres tests moquent `fetch`.
//
// Auto-skip si ni CLOUDFLARE_API_TOKEN ni POLLINATION_API_KEY → inerte dans
// le job CI `test` (pas de clé) et en dev sans clé. À lancer AVANT un
// déploiement quand on touche à la cascade d'images :
//   npm run check:image-gen   (lit .env.local)
//   IMAGE_PROVIDER=pollinations-klein npm run check:image-gen
//
// Volontairement PAS une gate PR : APIs gratuites externes non maîtrisées,
// flaky par nature. La détection continue reste le smoke prod (`smoke.yml`) —
// qui, lui, n'exécute jamais lib/image-gen.ts (mocké via IMAGE_GEN_DISABLE).

import { describe, it, expect } from 'vitest';
import { generateCardImage } from './image-gen';

const RUN = !!process.env.CLOUDFLARE_API_TOKEN || !!process.env.POLLINATION_API_KEY;

describe.skipIf(!RUN)('generateCardImage — appel réel (check pré-déploiement)', () => {
  it(
    'génère une image via le fournisseur configuré (ou la cascade par défaut)',
    async () => {
      const provider = process.env.IMAGE_PROVIDER ?? 'cascade par défaut (Cloudflare klein en tête)';
      console.log(`[check:image-gen] fournisseur(s) testé(s) : ${provider}`);

      const result = await generateCardImage('a small red wooden birdhouse, side view', {
        stage: 'base',
        register: 'mignon',
        family: 'animal-reel',
        type: 'FIRE',
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.buffer.length).toBeGreaterThan(0);
        expect(result.contentType).toMatch(/^image\//);
      }
    },
    // Génération réelle : plusieurs providers en
    // cascade. Marge large (prod Vercel = 300s).
    120_000
  );
});
