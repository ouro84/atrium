// @vitest-environment jsdom
// Bout en bout, SANS mock du sondeur ni du hook (#154, PR 3) : deux cartes sans
// illustration montées ensemble partagent une seule file. Avant, chacune
// sondait seule (`select('*').eq('id')` toutes les 1,8 s, 16 requêtes chacune
// en 25 s). Ici : au plus 7 requêtes `in('id', ids)` en tout. Ce fichier ne
// contient qu'un test : le singleton du sondeur est neuf (isolation par fichier).

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import type { CardBaseProps } from '@/components/card/CardBase';

const inCalls: string[][] = [];
const otherQueries = vi.fn();
const rendered: Record<string, boolean | undefined> = {};

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        in: async (_column: string, ids: string[]) => {
          inCalls.push(ids);
          return { data: ids.map((id) => ({ id, image_url_base: null, rarity: 'SR' })), error: null };
        },
        eq: otherQueries,
      }),
    }),
  }),
}));

vi.mock('@/components/card/CardBase', () => ({
  CardBase: (props: CardBaseProps) => {
    rendered[props.card.id] = props.artPending;
    return null;
  },
}));

import { PendingCardArt } from './PendingCardArt';

function props(id: string): CardBaseProps {
  return { card: { id, image_url_base: null, rarity: 'SR' } } as unknown as CardBaseProps;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('PendingCardArt : sondage groupé de bout en bout', () => {
  it('deux cartes sans illustration pendant 25 s : au plus 7 requêtes in, aucune requête par carte, puis plus d’attente', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    render(
      <>
        <PendingCardArt {...props('a')} />
        <PendingCardArt {...props('b')} />
      </>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(inCalls).toHaveLength(1);
    expect(inCalls[0]).toEqual(['a', 'b']);
    expect(rendered).toEqual({ a: true, b: true });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(25_000);
    });

    expect(inCalls.length).toBeLessThanOrEqual(7);
    for (const ids of inCalls) expect(ids).toEqual(['a', 'b']);
    expect(otherQueries).not.toHaveBeenCalled();
    expect(rendered).toEqual({ a: false, b: false });
    expect(vi.getTimerCount()).toBe(0);
  });
});
