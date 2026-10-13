// lib/__tests__/supabase-mock.ts
// Helper de test (PAS un suite Vitest — nom hors `*.test.ts`).
// Mock chaînable + thenable du client Supabase serveur pour tester
// les Server Actions et les Route Handlers sans base réelle.
//
// Chaque appel `.from(table)` renvoie le MÊME builder partagé : toutes les
// méthodes de chaîne (select/insert/update/delete/eq/single…) sont des vi.fn
// qui renvoient le builder, ce qui permet d'asserter les arguments. Le builder
// est thenable : chaque `await` consomme la prochaine réponse de la file FIFO
// `responses`, dans l'ordre où les requêtes sont émises par le code testé.

import { vi } from 'vitest';

export type QueryResult = {
  data?: unknown;
  error?: unknown;
  count?: number | null;
};

export type MockUser = {
  id: string;
  email?: string;
  created_at?: string;
  user_metadata?: Record<string, unknown>;
};

export type MockSupabaseOptions = {
  /** Utilisateur retourné par auth.getUser (null = non authentifié). */
  user?: MockUser | null;
  /** File FIFO des résultats renvoyés à chaque `await` sur le query builder. */
  responses?: QueryResult[];
  /** Erreur renvoyée par auth.signOut. */
  signOutError?: unknown;
  /** Erreur renvoyée par auth.verifyOtp. */
  verifyOtpError?: unknown;
  /** Erreur renvoyée par auth.updateUser. */
  updateUserError?: unknown;
};

const CHAIN_METHODS = [
  'select',
  'insert',
  'update',
  'delete',
  'upsert',
  'eq',
  'neq',
  'in',
  'is',
  'order',
  'single',
  'maybeSingle',
  'limit',
] as const;

export type MockSupabase = ReturnType<typeof makeSupabase>;

export function makeSupabase(opts: MockSupabaseOptions = {}) {
  const queue: QueryResult[] = [...(opts.responses ?? [])];

  const builder = {} as Record<string, ReturnType<typeof vi.fn>> & {
    then: (onFulfilled: (v: QueryResult) => unknown, onRejected?: (e: unknown) => unknown) => Promise<unknown>;
  };

  for (const m of CHAIN_METHODS) {
    builder[m] = vi.fn(() => builder);
  }

  // Rend le builder awaitable : consomme la prochaine réponse de la file.
  builder.then = (onFulfilled, onRejected) => {
    const next = queue.shift() ?? {};
    return Promise.resolve(next).then(onFulfilled, onRejected);
  };

  const from = vi.fn(() => builder);

  const auth = {
    getUser: vi.fn(async () => ({ data: { user: opts.user ?? null } })),
    signOut: vi.fn(async () => ({ error: opts.signOutError ?? null })),
    verifyOtp: vi.fn(async () => ({ error: opts.verifyOtpError ?? null })),
    updateUser: vi.fn(async () => ({ error: opts.updateUserError ?? null })),
  };

  return {
    from,
    auth,
    /** Builder partagé — pour asserter les appels de chaîne (ex. eq('status','DECK')). */
    _builder: builder,
    /** Nombre de réponses non consommées (0 attendu si le flux est complet). */
    remaining: () => queue.length,
  };
}
