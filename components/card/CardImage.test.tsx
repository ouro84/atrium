// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { CardImage } from './CardImage';
import { CARD_ART_SIZE, CARD_DECOR_SIZE } from '@/lib/card-image-sizes';
import { imgSrc, optimizedSrc } from './test-utils/optimized-src';

afterEach(cleanup);

const SIZES = '(min-width: 768px) 290px, 268px';
const ART = 'https://cdn.test/a.webp?v=1';

function img(container: HTMLElement): HTMLImageElement {
  const el = container.querySelector('img');
  if (!el) throw new Error('aucune image rendue');
  return el;
}

describe('CardImage — illustration (kind="art")', () => {
  it('rend l’URL d’optimisation de l’URL donnée, `?v=` compris, avec sizes, lazy et la classe', () => {
    const { container } = render(<CardImage src={ART} kind="art" sizes={SIZES} className="maClasse" />);
    const el = img(container);
    expect(imgSrc(el)).toBe(optimizedSrc(ART, SIZES));
    expect(imgSrc(el)).toContain(encodeURIComponent(ART));
    expect(el.getAttribute('srcset')).toBeTruthy();
    expect(el.getAttribute('sizes')).toBe(SIZES);
    expect(el.getAttribute('loading')).toBe('lazy');
    expect(el.getAttribute('decoding')).toBe('async');
    expect(el.className).toContain('maClasse');
    expect(el.getAttribute('alt')).toBe('');
  });

  it('deux versions d’une même illustration donnent deux src différents', () => {
    const a = render(<CardImage src="https://cdn.test/a.webp?v=1" kind="art" sizes={SIZES} />);
    const srcA = imgSrc(img(a.container));
    cleanup();
    const b = render(<CardImage src="https://cdn.test/a.webp?v=2" kind="art" sizes={SIZES} />);
    expect(imgSrc(img(b.container))).not.toBe(srcA);
  });

  it('fixe 1024 x 720', () => {
    const { container } = render(<CardImage src={ART} kind="art" sizes={SIZES} />);
    expect(img(container).getAttribute('width')).toBe(String(CARD_ART_SIZE.width));
    expect(img(container).getAttribute('height')).toBe(String(CARD_ART_SIZE.height));
  });

  it('priority → pas de loading="lazy"', () => {
    const { container } = render(<CardImage src={ART} kind="art" sizes={SIZES} priority />);
    expect(img(container).getAttribute('loading')).not.toBe('lazy');
  });

  it('sans sizes, le défaut de la carte est utilisé', () => {
    const { container } = render(<CardImage src={ART} kind="art" />);
    expect(img(container).getAttribute('sizes')).toBeTruthy();
  });

  it('le premier error replie sur l’URL brute, sans appeler onError', () => {
    const onError = vi.fn();
    const { container } = render(<CardImage src={ART} kind="art" sizes={SIZES} onError={onError} />);
    const before = img(container);
    fireEvent.error(before);
    const after = img(container);
    expect(imgSrc(after)).toBe(ART);
    expect(after.getAttribute('srcset')).toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });

  it('le second error appelle onError une fois, le troisième ne le rappelle pas', () => {
    const onError = vi.fn();
    const { container } = render(<CardImage src={ART} kind="art" sizes={SIZES} onError={onError} />);
    fireEvent.error(img(container));
    fireEvent.error(img(container));
    expect(onError).toHaveBeenCalledTimes(1);
    fireEvent.error(img(container));
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('changer src remet le repli à zéro', () => {
    const onError = vi.fn();
    const { container, rerender } = render(<CardImage src={ART} kind="art" sizes={SIZES} onError={onError} />);
    fireEvent.error(img(container));
    expect(imgSrc(img(container))).toBe(ART);

    const next = 'https://cdn.test/a.webp?v=2';
    rerender(<CardImage src={next} kind="art" sizes={SIZES} onError={onError} />);
    expect(imgSrc(img(container))).toBe(optimizedSrc(next, SIZES));
    fireEvent.error(img(container));
    expect(onError).not.toHaveBeenCalled();
    fireEvent.error(img(container));
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe('CardImage — décor (kind="decor")', () => {
  const DECOR = '/decors/fire-2.webp';

  it('rend toujours l’URL brute (ruling : jamais l’optimiseur), sans srcset, 720 x 1008, lazy', () => {
    const { container } = render(<CardImage src={DECOR} kind="decor" sizes={SIZES} aria-hidden className="d" />);
    const el = img(container);
    expect(imgSrc(el)).toBe(DECOR);
    expect(el.getAttribute('srcset')).toBeNull();
    expect(el.getAttribute('width')).toBe(String(CARD_DECOR_SIZE.width));
    expect(el.getAttribute('height')).toBe(String(CARD_DECOR_SIZE.height));
    expect(el.getAttribute('loading')).toBe('lazy');
    expect(el.getAttribute('decoding')).toBe('async');
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.className).toContain('d');
  });

  it('un décor absolu aussi reste brut', () => {
    const { container } = render(<CardImage src="https://cdn.test/decor.webp" kind="decor" />);
    expect(imgSrc(img(container))).toBe('https://cdn.test/decor.webp');
  });

  it('priority retire le lazy', () => {
    const { container } = render(<CardImage src={DECOR} kind="decor" priority />);
    expect(img(container).getAttribute('loading')).not.toBe('lazy');
  });

  it('le premier error appelle onError (rien à replier), une seule fois', () => {
    const onError = vi.fn();
    const { container } = render(<CardImage src={DECOR} kind="decor" onError={onError} />);
    fireEvent.error(img(container));
    expect(onError).toHaveBeenCalledTimes(1);
    fireEvent.error(img(container));
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe('CardImage — développement (hôte non déclaré)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('en développement, une URL d’un hôte hors Supabase reste brute (le chargeur de Next lèverait sinon) ; son 1er error prévient le parent', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abc.supabase.co');
    const onError = vi.fn();
    const url = 'https://picsum.photos/seed/x/400/560';
    const { container } = render(<CardImage src={url} kind="art" sizes={SIZES} onError={onError} />);
    expect(imgSrc(img(container))).toBe(url);
    expect(img(container).getAttribute('srcset')).toBeNull();
    fireEvent.error(img(container));
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe('CardImage — gestionnaire onError stable (revue #154)', () => {
  // `<Image onError>` refait `img.src = img.src` chaque fois que l'identité de `onError` change
  // (image-component.js, `ownRef`) : un gestionnaire recréé à chaque rendu relance la requête d'une image en
  // échec, et boucle à l'infini quand l'URL brute échoue aussi. On compte les écritures de la propriété `src`.
  const proto = HTMLImageElement.prototype;
  const original = Object.getOwnPropertyDescriptor(proto, 'src')!;
  let writes = 0;
  beforeEach(() => {
    writes = 0;
    Object.defineProperty(proto, 'src', {
      configurable: true,
      get() {
        return original.get!.call(this);
      },
      set(value: string) {
        writes++;
        original.set!.call(this, value);
      },
    });
  });
  afterEach(() => {
    Object.defineProperty(proto, 'src', original);
  });

  it('un nouveau rendu du parent (onError d’identité neuve) ne réassigne pas le src', () => {
    const { container, rerender } = render(<CardImage src={ART} kind="art" sizes={SIZES} onError={() => {}} />);
    const afterMount = writes;
    rerender(<CardImage src={ART} kind="art" sizes={SIZES} onError={() => {}} />);
    rerender(<CardImage src={ART} kind="art" sizes={SIZES} onError={() => {}} />);
    expect(writes).toBe(afterMount);
    expect(img(container)).toBeTruthy();
  });

  it('une image qui échoue pour de bon : plus aucune réassignation du src après le repli, parent prévenu une fois', () => {
    const onError = vi.fn();
    const { container } = render(<CardImage src={ART} kind="art" sizes={SIZES} onError={onError} />);
    fireEvent.error(img(container)); // repli sur l'URL brute (un seul changement de src attendu)
    const afterFallback = writes;
    fireEvent.error(img(container)); // l'URL brute échoue aussi : rapport au parent
    for (let i = 0; i < 5; i++) fireEvent.error(img(container));
    expect(writes).toBe(afterFallback);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('le parent est appelé avec son onError le plus récent', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { container, rerender } = render(<CardImage src={ART} kind="art" sizes={SIZES} onError={first} />);
    rerender(<CardImage src={ART} kind="art" sizes={SIZES} onError={second} />);
    fireEvent.error(img(container));
    fireEvent.error(img(container));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
