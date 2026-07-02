import { describe, it, expect } from 'vitest';
import { requireUserId } from '@/lib/scope';

describe('requireUserId', () => {
  it("retourne l'id quand l'utilisateur existe", () => {
    expect(requireUserId({ id: 'user-123' })).toBe('user-123');
  });
  it('throw UNAUTHENTICATED quand user est null', () => {
    expect(() => requireUserId(null)).toThrowError('UNAUTHENTICATED');
  });
});
