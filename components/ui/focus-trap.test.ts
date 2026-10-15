// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { trapTab } from './focus-trap';

function setup() {
  document.body.innerHTML = `
    <div id="c"><button id="a">a</button><button id="b" disabled>b</button><textarea id="t"></textarea><button id="z">z</button></div>
    <button id="out">out</button>`;
  return document.getElementById('c')!;
}

function tab(shiftKey = false) {
  return new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true });
}

afterEach(() => { document.body.innerHTML = ''; });

describe('trapTab', () => {
  it('Tab sur le dernier → premier', () => {
    const c = setup();
    document.getElementById('z')!.focus();
    const e = tab();
    trapTab(e, c);
    expect(document.activeElement?.id).toBe('a');
    expect(e.defaultPrevented).toBe(true);
  });
  it('Maj+Tab sur le premier → dernier', () => {
    const c = setup();
    document.getElementById('a')!.focus();
    trapTab(tab(true), c);
    expect(document.activeElement?.id).toBe('z');
  });
  it('focus hors du conteneur → ramené au premier', () => {
    const c = setup();
    document.getElementById('out')!.focus();
    trapTab(tab(), c);
    expect(document.activeElement?.id).toBe('a');
  });
  it('au milieu → laisse le navigateur faire', () => {
    const c = setup();
    document.getElementById('t')!.focus();
    const e = tab();
    trapTab(e, c);
    expect(e.defaultPrevented).toBe(false);
  });
});
