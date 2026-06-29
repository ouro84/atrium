import { describe, it, expect } from 'vitest';
import { getStage, getProgressPercent } from './card-evolution';

describe('getStage', () => {
  it('returns base when questsTotal is 0', () => {
    expect(getStage(0, 0)).toBe('base');
  });

  it('returns shiny when all quests completed', () => {
    expect(getStage(3, 3)).toBe('shiny');
    expect(getStage(10, 10)).toBe('shiny');
    expect(getStage(15, 15)).toBe('shiny');
  });

  it('returns base for 0–3 completed', () => {
    expect(getStage(0, 10)).toBe('base');
    expect(getStage(1, 10)).toBe('base');
    expect(getStage(3, 10)).toBe('base');
  });

  it('returns nv1 for 4–9 completed', () => {
    expect(getStage(4, 10)).toBe('nv1');
    expect(getStage(7, 12)).toBe('nv1');
    expect(getStage(9, 15)).toBe('nv1');
  });

  it('returns nv2 for 10+ completed (not all)', () => {
    expect(getStage(10, 15)).toBe('nv2');
    expect(getStage(12, 15)).toBe('nv2');
    expect(getStage(14, 15)).toBe('nv2');
  });

  it('shiny overrides nv2 when 100% complete', () => {
    expect(getStage(10, 10)).toBe('shiny');
    expect(getStage(15, 15)).toBe('shiny');
  });

  it('small project: 1–3 quests only reaches base then shiny', () => {
    expect(getStage(0, 3)).toBe('base');
    expect(getStage(2, 3)).toBe('base');
    expect(getStage(3, 3)).toBe('shiny');
  });
});

describe('getProgressPercent', () => {
  it('returns 0 when questsTotal is 0', () => {
    expect(getProgressPercent(0, 0)).toBe(0);
  });

  it('returns 0 when nothing completed', () => {
    expect(getProgressPercent(0, 10)).toBe(0);
  });

  it('returns 100 when all completed', () => {
    expect(getProgressPercent(10, 10)).toBe(100);
  });

  it('rounds to nearest integer', () => {
    expect(getProgressPercent(1, 3)).toBe(33);
    expect(getProgressPercent(2, 3)).toBe(67);
    expect(getProgressPercent(7, 12)).toBe(58);
  });
});
