// lib/llm.ts
// Cascade LLM de génération de carte (ADR-04, issue #150). Gemini d'abord
// (free tier, sortie structurée native), GLM gratuit de z.ai en dernier
// secours. Chaque appel est borné (45 s Gemini, 120 s GLM : mesures réelles
// 36 à 71 s sur GLM), et toute la cascade tient dans une échéance de 270 s
// depuis le début de la requête, sous la limite de 300 s de Vercel.
import { createDeadline, withTimeout, TimeoutError, sleep } from '@/lib/deadline';
import {
  callGemini, callGlm, extractJson, LlmCallError,
  type LlmModel, type LlmProvider, type ProviderCall,
} from '@/lib/llm-providers';
import {
  RESPONSE_SCHEMA, STAGE_RESPONSE_SCHEMA, applyOverrides, validateGeneratedCard, validateGeneratedStage,
  type GeneratedCard, type GeneratedStage, type GenerateOptions,
} from '@/lib/llm-card';
import { buildPrompt, buildStagePrompt, type StageRequest } from '@/lib/llm-prompt';
import type { CardRarity, CardType } from '@/types';
import type { CreatureDesign } from '@/lib/creature-design';

// Retirés le 2026-10-13 (page « deprecations » Google du 2026-10-12) :
// gemini-3.5-flash (redirigé vers 3.6), gemini-3.1-flash-lite-preview (arrêt
// 25 mai 2026), gemini-3.1-flash-lite (arrêt au plus tôt 7 mai 2027).
// Écarté : gemini-3.8-flash, 114 s à plus de 200 s pour un prompt d'une ligne
// (mesuré le 2026-10-13) — forçable via GEMINI_MODELS.
const GEMINI_DEFAULT = ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];
// Modèles gratuits de l'endpoint général z.ai (jamais le Coding Plan, réservé
// aux outils de code officiels). 4.7 est souvent saturé (code 1305, réponse
// en moins d'une seconde) : la bascule vers 4.5 ne coûte presque rien.
const GLM_DEFAULT = ['glm-4.7-flash', 'glm-4.5-flash'];

const gemini = (id: string): LlmModel => ({ provider: 'gemini', id });
const glm = (id: string): LlmModel => ({ provider: 'glm', id });

export const DEFAULT_CASCADE: readonly LlmModel[] = [...GEMINI_DEFAULT.map(gemini), ...GLM_DEFAULT.map(glm)];

// Smoke prod (issue #58) : modèle isolé, pour ne pas consommer le quota du
// premier maillon à chaque déploiement.
export const SMOKE_TEST_MODEL: LlmModel = gemini('gemini-3.5-flash-lite');
// Le smoke n'a pas de modèle de secours : un 503 « high demand » passager le
// faisait rougir sans régression (2026-10-13). Trois tentatives sur le même
// modèle l'absorbent ; un modèle retiré (404) échoue aux trois, donc le smoke
// signale toujours une dépréciation.
export const SMOKE_TEST_CASCADE: readonly LlmModel[] = [SMOKE_TEST_MODEL, SMOKE_TEST_MODEL, SMOKE_TEST_MODEL];

export const PROVIDER_TIMEOUT_MS: Record<LlmProvider, number> = { gemini: 45_000, glm: 120_000 };
export const LLM_BUDGET_MS = 270_000;
export const MIN_ATTEMPT_MS = 5_000;
const RETRY_DELAY_MS = 2_000;
// Pause avant de retenter un modèle qui vient de basculer (cascade où il se
// répète, ex. SMOKE_TEST_CASCADE) : une surcharge ne se résorbe pas en 0 s.
const SAME_MODEL_SWITCH_DELAY_MS = 5_000;

const CALLS: Record<LlmProvider, ProviderCall> = { gemini: callGemini, glm: callGlm };

export type GenerationRun = { models?: LlmModel[]; startedAt?: number };

// GLM_MODEL > GEMINI_MODEL > (GEMINI_MODELS ou Gemini par défaut) + GLM par défaut.
export function resolveCascade(): LlmModel[] {
  const singleGlm = process.env.GLM_MODEL?.trim();
  if (singleGlm) return [glm(singleGlm)];
  const singleGemini = process.env.GEMINI_MODEL?.trim();
  if (singleGemini) return [gemini(singleGemini)];
  const list = process.env.GEMINI_MODELS?.split(',').map(s => s.trim()).filter(Boolean);
  const geminiPart = (list && list.length > 0 ? list : GEMINI_DEFAULT).map(gemini);
  if (!process.env.GLM_API_KEY) {
    console.warn('[llm] GLM_API_KEY absente — dernier secours GLM désactivé');
    return geminiPart;
  }
  return [...geminiPart, ...GLM_DEFAULT.map(glm)];
}

function isSwitchError(err: unknown): boolean {
  return err instanceof TimeoutError || (err instanceof LlmCallError && err.switchNow);
}

export async function runCascade<T>(
  prompt: string,
  schema: object,
  accept: (data: unknown) => T,
  run: GenerationRun = {}
): Promise<T> {
  const models = run.models && run.models.length > 0 ? run.models : resolveCascade();
  const deadline = createDeadline(run.startedAt ?? Date.now(), LLM_BUDGET_MS);

  const attempt = async (model: LlmModel): Promise<T> => {
    const timeoutMs = Math.min(PROVIDER_TIMEOUT_MS[model.provider], deadline.remainingMs());
    const text = await withTimeout(signal => CALLS[model.provider](model.id, prompt, schema, signal), timeoutMs);
    return accept(extractJson(text));
  };

  let lastError: unknown;
  for (const [i, model] of models.entries()) {
    if (deadline.remainingMs() < MIN_ATTEMPT_MS) break;
    try {
      return await attempt(model);
    } catch (err) {
      lastError = err;
      if (isSwitchError(err)) {
        console.warn(`[llm] ${model.provider}:${model.id} indisponible (${(err as Error).message}) — modèle suivant`);
        const next = models[i + 1];
        const sameNext = next && next.provider === model.provider && next.id === model.id;
        if (sameNext && deadline.remainingMs() >= SAME_MODEL_SWITCH_DELAY_MS + MIN_ATTEMPT_MS) {
          await sleep(SAME_MODEL_SWITCH_DELAY_MS);
        }
        continue;
      }
    }
    if (deadline.remainingMs() < RETRY_DELAY_MS + MIN_ATTEMPT_MS) break;
    await sleep(RETRY_DELAY_MS);
    try {
      return await attempt(model);
    } catch (err) {
      lastError = err;
      console.warn(`[llm] ${model.provider}:${model.id} en échec après retry (${(err as Error).message}) — modèle suivant`);
    }
  }
  throw lastError ?? new Error('Génération échouée : échéance atteinte avant tout appel');
}

export async function generateCard(
  title: string,
  category: string,
  element: CardType,
  design: CreatureDesign,
  opts?: GenerateOptions,
  run?: GenerationRun
): Promise<GeneratedCard> {
  return runCascade(buildPrompt(title, category, element, design, opts), RESPONSE_SCHEMA, data => {
    // Forçage utilisateur AVANT validation (issue #20) : une rareté/HP imposés
    // garantissent une carte conforme même si le LLM a dérivé.
    if (data && typeof data === 'object' && 'card' in data) {
      const d = data as { card: { rarity: CardRarity; hp: number } };
      d.card = applyOverrides(d.card, opts);
    }
    if (!validateGeneratedCard(data)) throw new LlmCallError('Réponse invalide (validation)', false);
    return data;
  }, run);
}

// Génère un seul stade (RG-20, réutilisé par #158). L'image_prompt renvoyé n'est
// pas fusionné : l'appelant applique fuseCreatureIdentity comme createCardRecord.
export async function generateStage(req: StageRequest, run?: GenerationRun): Promise<GeneratedStage> {
  return runCascade(buildStagePrompt(req), STAGE_RESPONSE_SCHEMA, data => {
    if (!validateGeneratedStage(data)) throw new LlmCallError('Stade invalide (validation)', false);
    return data;
  }, run);
}
