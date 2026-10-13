// lib/deadline.ts
// Timeouts par appel et échéance globale, partagés par la cascade texte
// (lib/llm.ts) et la cascade images (lib/image-gen.ts). Issue #150 : sans
// borne, un modèle qui ne répond pas consommait tout le budget de 300 s de la
// fonction Vercel et finissait en 504 sans carte. Basé sur setTimeout pour
// rester pilotable par les fake timers de Vitest.

export type Deadline = { readonly expiresAt: number; remainingMs(): number };

export function createDeadline(startedAt: number, budgetMs: number): Deadline {
  const expiresAt = startedAt + budgetMs;
  return { expiresAt, remainingMs: () => Math.max(0, expiresAt - Date.now()) };
}

export class TimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`Délai dépassé (${timeoutMs} ms)`);
    this.name = 'TimeoutError';
  }
}

export function withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> {
  if (timeoutMs <= 0) return Promise.reject(new TimeoutError(timeoutMs));
  const controller = new AbortController();
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError(timeoutMs));
    }, timeoutMs);
    fn(controller.signal).then(
      value => { clearTimeout(timer); resolve(value); },
      err => { clearTimeout(timer); reject(err); }
    );
  });
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
