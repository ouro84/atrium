// lib/llm-providers.ts
// Adaptateurs des fournisseurs LLM de la cascade (issue #150). Chaque
// adaptateur renvoie le texte JSON brut et traduit ses erreurs en
// LlmCallError, dont `switchNow` dit à l'orchestrateur (lib/llm.ts) s'il faut
// passer au modèle suivant sans retenter. Les timeouts sont posés par
// l'orchestrateur via le signal.
import { GoogleGenAI } from '@google/genai';

export type LlmProvider = 'gemini' | 'glm';
export type LlmModel = { provider: LlmProvider; id: string };
export type ProviderCall = (modelId: string, prompt: string, schema: object, signal: AbortSignal) => Promise<string>;

export class LlmCallError extends Error {
  constructor(message: string, readonly switchNow: boolean) {
    super(message);
    this.name = 'LlmCallError';
  }
}

// Mesures réelles du 2026-10-13 : GLM entoure parfois le JSON de ```json.
export function extractJson(text: string): unknown {
  const unfenced = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(unfenced);
  } catch {
    throw new LlmCallError(`JSON illisible : ${text.slice(0, 120)}`, false);
  }
}

// Quota épuisé (429), modèle absent (404) ou surchargé (503) : un autre modèle
// a sa propre capacité, inutile de retenter celui-ci.
function isGeminiSwitchError(err: unknown): boolean {
  const e = err as { status?: number; message?: string } | null;
  if (e?.status === 429 || e?.status === 404 || e?.status === 503) return true;
  const msg = typeof e?.message === 'string' ? e.message : '';
  return /RESOURCE_EXHAUSTED|quota|\b429\b|NOT_FOUND|not found|\b404\b|\b503\b|UNAVAILABLE/i.test(msg);
}

function isAbort(err: unknown): boolean {
  return (err as { name?: string } | null)?.name === 'AbortError';
}

export const callGemini: ProviderCall = async (modelId, prompt, schema, signal) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new LlmCallError('Gemini non configuré (GEMINI_API_KEY absente)', true);
  const ai = new GoogleGenAI({ apiKey: key });
  let text: string | undefined;
  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: prompt,
      config: { responseMimeType: 'application/json', responseSchema: schema, abortSignal: signal },
    });
    text = response.text;
  } catch (err) {
    if (isAbort(err)) throw err;
    throw new LlmCallError(`Gemini ${modelId} : ${(err as Error).message}`, isGeminiSwitchError(err));
  }
  if (!text) throw new LlmCallError(`Gemini ${modelId} : réponse vide`, false);
  return text;
};

export const GLM_ENDPOINT = 'https://api.z.ai/api/paas/v4/chat/completions';

type GlmBody = {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { code?: string; message?: string };
};

// z.ai n'accepte que `json_object` (pas `json_schema`) : le schéma passe dans
// le prompt et la conformité est vérifiée par validateGeneratedCard.
// Toute réponse HTTP non-2xx bascule : 1305 (surcharge, observée en 429 sur
// le tier gratuit), 1211 (modèle inconnu), 1000 (clé invalide), 5xx.
export const callGlm: ProviderCall = async (modelId, prompt, schema, signal) => {
  const key = process.env.GLM_API_KEY;
  if (!key) throw new LlmCallError('GLM non configuré (GLM_API_KEY absente)', true);
  const content =
    `${prompt}\n\nRéponds UNIQUEMENT avec un objet JSON conforme à ce JSON Schema ` +
    `(tous les champs "required" présents et non vides, aucun texte autour) :\n${JSON.stringify(schema)}`;
  let res: Response;
  try {
    res = await fetch(GLM_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: modelId,
        messages: [{ role: 'user', content }],
        response_format: { type: 'json_object' },
        thinking: { type: 'disabled' },
      }),
      signal,
    });
  } catch (err) {
    if (isAbort(err)) throw err;
    throw new LlmCallError(`GLM ${modelId} : ${(err as Error).message}`, false);
  }
  const body = (await res.json().catch(() => null)) as GlmBody | null;
  if (!res.ok) {
    const code = body?.error?.code ?? '?';
    throw new LlmCallError(`GLM ${modelId} : HTTP ${res.status} code ${code} ${body?.error?.message ?? ''}`.trim(), true);
  }
  const text = body?.choices?.[0]?.message?.content;
  if (!text) throw new LlmCallError(`GLM ${modelId} : réponse vide`, false);
  return text;
};
