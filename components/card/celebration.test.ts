// components/card/celebration.test.ts
import { describe, it, expect } from 'vitest';
import { celebrationClass } from './celebration';

describe('celebrationClass', () => {
  it('classe de stade, de complétion, ou rien', () => {
    expect(celebrationClass('stage')).toMatch(/celebrateStage/);
    expect(celebrationClass('complete')).toMatch(/celebrateComplete/);
    expect(celebrationClass(null)).toBe('');
  });
});
