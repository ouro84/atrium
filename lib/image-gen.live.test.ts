// lib/image-gen.live.test.ts
// Check "smoke" du VRAI appel à la cascade d'images — la seule chose qui
// aurait attrapé un contrat API erroné (endpoint HF non confirmé à 100%,
// forme exacte de la réponse Cloudflare) : les autres tests moquent `fetch`.
//
// Auto-skip si ni CLOUDFLARE_API_TOKEN ni HUGGINGFACE_API_TOKEN → inerte dans
// le job CI `test` (pas de clé) et en dev sans clé. À lancer AVANT un
// déploiement quand on touche à la cascade d'images :
//   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... npm run check:image-gen
//   (ou HUGGINGFACE_API_TOKEN=... IMAGE_PROVIDER=huggingface npm run check:image-gen)
//
// Volontairement PAS une gate PR : APIs gratuites externes non maîtrisées,
// flaky par nature. La détection continue reste le smoke prod (`smoke.yml`) —
// qui, lui, n'exécute jamais lib/image-gen.ts (mocké via IMAGE_GEN_DISABLE).

import { describe, it, expect } from 'vitest';
import { generateCardImage } from './image-gen';

const RUN = !!process.env.CLOUDFLARE_API_TOKEN || !!process.env.HUGGINGFACE_API_TOKEN;

describe.skipIf(!RUN)('generateCardImage — appel réel (check pré-déploiement)', () => {
  it(
    'génère une image via le fournisseur configuré (ou la cascade par défaut)',
    async () => {
      const provider = process.env.IMAGE_PROVIDER ?? 'cascade par défaut (Cloudflare en tête)';
      console.log(`[check:image-gen] fournisseur(s) testé(s) : ${provider}`);

      const result = await generateCardImage('a small red wooden birdhouse, side view', {
        stage: 'base',
        register: 'mignon',
        family: 'animal-reel',
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.buffer.length).toBeGreaterThan(0);
        expect(result.contentType).toMatch(/^image\//);
      }
    },
    // Génération réelle : cold start HF possible, plusieurs providers en
    // cascade. Marge large (prod Vercel = 300s).
    120_000
  );
});
