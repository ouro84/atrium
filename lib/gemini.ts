// lib/gemini.ts
import { GoogleGenAI } from '@google/genai';
import type { CardRarity, CardType } from '@/types';
import type { CreatureDesign } from '@/lib/creature-design';
import { VALID_RARITIES, isValidRarity } from '@/lib/rarity';
import { applyOverrides, validateGeneratedCard, RESPONSE_SCHEMA, type GeneratedCard, type GenerateOptions } from '@/lib/llm-card';
import { buildPrompt } from '@/lib/llm-prompt';

// Réexports temporaires : lib/gemini.ts est supprimé plus tard, ses importeurs (route.ts, card-creation.ts, actions.ts) restent valides d'ici là.
export { VALID_RARITIES, isValidRarity };
export * from '@/lib/llm-card';
export { buildPrompt } from '@/lib/llm-prompt';


// Cascade de modèles Gemini. Chaque modèle free tier a son propre quota
// quotidien (~20 req/jour) : on les enchaîne pour cumuler la capacité et
// survivre à un quota épuisé (429) ou un modèle retiré (404, cf.
// `gemini-2.0-flash` dont le free tier est passé à limit:0).
//
// Résolution : `GEMINI_MODEL` (unique, override explicite) > `GEMINI_MODELS`
// (liste CSV) > cascade par défaut. IDs vérifiés en live (models.list + vrai
// appel). Écartés : toute la famille 2.0 (free tier passé à limit:0),
// `gemini-3-flash-preview` (échecs/latence instables), variantes *-image/*-tts.
// Note : `gemini-3.0-flash` et `gemini-3.5-flash-lite` n'existent pas comme IDs ;
// les équivalents v3 réels sont les `gemini-3.1-flash-lite*`.
// Ordre : du plus récent au plus ancien (par version ; stable avant preview).
const DEFAULT_MODELS = [
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
];

// Modèle dédié au smoke test prod (issue #58) : quota ~500 req/jour (vs ~20 sur
// les autres), pour ne pas grignoter le quota des modèles performants réservés
// aux vrais users à chaque déploiement (smoke tourne à chaque deploy prod).
export const SMOKE_TEST_MODEL = 'gemini-3.1-flash-lite';

function resolveModels(): string[] {
  const single = process.env.GEMINI_MODEL?.trim();
  if (single) return [single];
  const list = process.env.GEMINI_MODELS?.split(',').map(s => s.trim()).filter(Boolean);
  return list && list.length > 0 ? list : DEFAULT_MODELS;
}

// Vrai si l'erreur justifie de passer AU MODÈLE SUIVANT sans retenter le même :
// quota épuisé (429), modèle absent (404) ou modèle surchargé (503 UNAVAILABLE
// « high demand »). Dans ces cas, un autre modèle a sa propre capacité → inutile
// d'attendre/retenter le modèle en défaut.
function shouldSwitchModel(err: unknown): boolean {
  const e = err as { status?: number; message?: string } | null;
  if (e?.status === 429 || e?.status === 404 || e?.status === 503) return true;
  const msg = typeof e?.message === 'string' ? e.message : '';
  return /RESOURCE_EXHAUSTED|quota|\b429\b|NOT_FOUND|not found|\b404\b|\b503\b|UNAVAILABLE/i.test(msg);
}

export async function generateCard(
  title: string,
  category: string,
  element: CardType,
  design: CreatureDesign,
  opts?: GenerateOptions,
  // Override explicite de la liste de modèles (issue #58 : isole le smoke test
  // prod sur SMOKE_TEST_MODEL, sans toucher à la cascade des vrais users).
  modelsOverride?: string[]
): Promise<GeneratedCard> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const models = modelsOverride && modelsOverride.length > 0 ? modelsOverride : resolveModels();

  async function attempt(model: string): Promise<GeneratedCard> {
    const response = await ai.models.generateContent({
      model,
      contents: buildPrompt(title, category, element, design, opts),
      config: {
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    });
    const text = response.text;
    if (!text) throw new Error('Gemini returned empty response');
    const data = JSON.parse(text) as unknown;
    // Forçage utilisateur AVANT validation (issue #20) : une rareté/HP imposés
    // garantissent une carte cohérente avec le schéma même si le LLM a dérivé.
    if (data && typeof data === 'object' && 'card' in data) {
      const d = data as { card: { rarity: CardRarity; hp: number } };
      d.card = applyOverrides(d.card, opts);
    }
    if (!validateGeneratedCard(data)) throw new Error('Gemini response failed validation');
    return data;
  }

  let lastError: unknown;
  for (const model of models) {
    try {
      return await attempt(model);
    } catch (err) {
      lastError = err;
      // Quota / modèle absent / surchargé : inutile de retenter, on bascule.
      if (shouldSwitchModel(err)) {
        console.warn(`[gemini] ${model} indisponible (quota/indispo/modèle) — bascule sur le modèle suivant`);
        continue;
      }
      // Erreur transitoire (timeout, format) : 1 retry sur le même modèle après 2s.
      try {
        await new Promise(r => setTimeout(r, 2000));
        return await attempt(model);
      } catch (retryErr) {
        lastError = retryErr;
        if (shouldSwitchModel(retryErr)) {
          console.warn(`[gemini] ${model} indisponible (quota/indispo/modèle) — bascule sur le modèle suivant`);
        }
        continue; // modèle suivant
      }
    }
  }
  throw lastError ?? new Error('Génération échouée : tous les modèles ont échoué');
}
