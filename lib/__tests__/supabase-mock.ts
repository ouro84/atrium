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

export type StorageMethod = 'createSignedUploadUrl' | 'createSignedUrls' | 'remove' | 'list';
const STORAGE_METHODS: readonly StorageMethod[] = ['createSignedUploadUrl', 'createSignedUrls', 'remove', 'list'];

// Réponse quand la file d'une méthode Storage est vide : succès vide.
const STORAGE_DEFAULTS: Record<StorageMethod, QueryResult> = {
  createSignedUploadUrl: { data: { signedUrl: 'https://storage.test/upload', token: 'upload-token', path: '' }, error: null },
  createSignedUrls: { data: [], error: null },
  remove: { data: [], error: null },
  list: { data: [], error: null },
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
  /** Files FIFO par méthode Storage (tous buckets confondus) ; file vide → STORAGE_DEFAULTS. */
  storage?: Partial<Record<StorageMethod, QueryResult[]>>;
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
  'gte',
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

  // Typé avec le nom de table : les tests appellent `client.from('cards')`
  // pour récupérer le builder partagé et asserter ses appels.
  const from = vi.fn<(table: string) => typeof builder>(() => builder);

  const auth = {
    getUser: vi.fn(async () => ({ data: { user: opts.user ?? null } })),
    signOut: vi.fn(async () => ({ error: opts.signOutError ?? null })),
    verifyOtp: vi.fn(async () => ({ error: opts.verifyOtpError ?? null })),
    updateUser: vi.fn(async () => ({ error: opts.updateUserError ?? null })),
  };

  const storageQueues = Object.fromEntries(
    STORAGE_METHODS.map(m => [m, [...(opts.storage?.[m] ?? [])]])
  ) as Record<StorageMethod, QueryResult[]>;
  const bucket = Object.fromEntries(
    STORAGE_METHODS.map(m => [m, vi.fn(async () => storageQueues[m].shift() ?? STORAGE_DEFAULTS[m])])
  ) as Record<StorageMethod, ReturnType<typeof vi.fn>>;
  const storage = { from: vi.fn(() => bucket) };

  return {
    from,
    auth,
    storage,
    /** Méthodes Storage partagées par tous les buckets — pour asserter les appels (ex. remove). */
    _bucket: bucket,
    /** Builder partagé — pour asserter les appels de chaîne (ex. eq('status','DECK')). */
    _builder: builder,
    /** Nombre de réponses non consommées (0 attendu si le flux est complet). */
    remaining: () => queue.length,
  };
}
