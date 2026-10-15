import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { makeSupabase } from '@/lib/__tests__/supabase-mock';
import { getRecentSyncEvents } from './sync-events';

const SINCE = '2026-09-15T00:00:00.000Z';
const hand = { id: 'c1', status: 'HAND', origin_title: 'Salle de bain', name_base: 'Carrelor' };
const archived = { id: 'c2', status: 'ARCHIVED', origin_title: null, name_base: 'Jardinus' };

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('getRecentSyncEvents', () => {
  it('fusionne quêtes et sous-étapes, marque les cartes archivées', async () => {
    const client = makeSupabase({
      responses: [
        { data: [{ synced_from_dodojo_at: '2026-10-15T21:00:00.000Z', cards: hand }], error: null },
        { data: [{ synced_from_dodojo_at: '2026-10-15T21:00:01.000Z', quests: { cards: archived } }], error: null },
      ],
    });
    const events = await getRecentSyncEvents(client as unknown as SupabaseClient, SINCE);
    expect(events).toEqual([
      { syncedAt: '2026-10-15T21:00:00.000Z', cardId: 'c1', cardLabel: 'Salle de bain', archived: false },
      { syncedAt: '2026-10-15T21:00:01.000Z', cardId: 'c2', cardLabel: 'Jardinus', archived: true },
    ]);
    expect(client._builder.gte).toHaveBeenCalledWith('synced_from_dodojo_at', SINCE);
  });

  it('erreur → liste vide, loggée', async () => {
    const client = makeSupabase({
      responses: [{ data: null, error: { message: 'boom' } }, { data: [], error: null }],
    });
    expect(await getRecentSyncEvents(client as unknown as SupabaseClient, SINCE)).toEqual([]);
    expect(console.error).toHaveBeenCalled();
  });
});
