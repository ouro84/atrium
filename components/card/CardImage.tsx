'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  CARD_ART_SIZE,
  CARD_DECOR_SIZE,
  CARD_IMAGE_QUALITY,
  CARD_IMAGE_SIZES,
} from '@/lib/card-image-sizes';

// Image d'une carte (issue #154, PR 2) : l'unique endroit où CardBase rend une illustration, un détourage
// ou un décor. `kind: 'art'` (illustrations et détourages Supabase, webp 1024 x 720) passe par l'optimiseur
// de Next ; `kind: 'decor'` (public/decors/*.webp, 720 x 1008) n'y passe JAMAIS : noms de fichier stables,
// et le TTL d'un an de l'optimiseur servirait un décor régénéré (`gen-decors --force`) périmé pendant un an.
// Un décor reste donc un `<img>` simple, lazy, servi avec le cache d'un jour de lib/static-cache.ts.
//
// Repli : l'optimiseur peut refuser (quota, 402, hôte non configuré, 400). Au premier `error` d'une image
// optimisée, la même `<img>` est rendue en `unoptimized` (URL brute) sans prévenir le parent ; au `error`
// suivant (l'URL brute échoue aussi), `onError` du parent est appelé UNE fois (RG-10 : CardBase retombe sur
// l'illustration brute). Un décor n'a pas de repli : son premier `error` prévient le parent. Le compteur est
// remis à zéro quand `src` change.
//
// Le gestionnaire passé à `<Image onError>` est STABLE (useCallback sans dépendance) : `next/image` refait
// `img.src = img.src` à chaque changement d'identité de `onError` (image-component.js, `ownRef`, rappelé par
// `useMergedRef` à chaque rendu), ce qui relancerait la requête d'une image en échec à chaque rendu, sans fin
// quand l'URL brute échoue aussi. Il lit `src`, `onError` du parent et `optimizable` dans une ref mise à jour
// dans un effet (jamais pendant le rendu), et seul le changement d'état « repli actif pour cet `src` » (une
// fois) provoque un rendu.
//
// `width`/`height` sont les dimensions d'ORIGINE, sans `fill` : le rendu est fixé par le CSS de CardBase
// (classes `artImage`, `artCutout`, `artDecor`, `lrStatue*`), qui ne change pas ; `className` atterrit sur
// l'`<img>` (les e2e cherchent `img[class*="lrStatue"]`).

const DIMENSIONS = { art: CARD_ART_SIZE, decor: CARD_DECOR_SIZE } as const;

// En développement seulement (NODE_ENV = 'development'), le chargeur de Next LÈVE une exception au rendu pour
// une URL absolue dont l'hôte n'est pas dans `images.remotePatterns` (cartes seedées sur picsum.photos, mock,
// etc.) : aucun `onError` ne rattrape ça, la page planterait. On saute alors l'optimiseur pour ces URL ; en
// production (et en test) Next ne lève rien et le repli sur `error` suffit. Même règle que lib/image-config.ts :
// l'hôte vient de NEXT_PUBLIC_SUPABASE_URL (inlinée côté client).
function isOptimizableInDev(src: string): boolean {
  if (process.env.NODE_ENV !== 'development') return true;
  if (src.startsWith('/') && !src.startsWith('//')) return true;
  try {
    const host = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : null;
    return host !== null && new URL(src).hostname === host;
  } catch {
    console.warn('[CardImage] URL d’illustration illisible : image non optimisée.');
    return false;
  }
}

export interface CardImageProps {
  src: string;
  kind: 'art' | 'decor';
  sizes?: string;
  /** Au-dessus de la ligne de flottaison : chargement immédiat (`loading="eager"`) au lieu de lazy. */
  priority?: boolean;
  className?: string;
  alt?: string;
  'aria-hidden'?: true;
  onError?: () => void;
}

export function CardImage({
  src,
  kind,
  sizes = CARD_IMAGE_SIZES.default,
  priority = false,
  className,
  alt = '',
  'aria-hidden': ariaHidden,
  onError,
}: CardImageProps) {
  const optimizable = kind === 'art' && isOptimizableInDev(src);
  // `src` pour lequel le repli (URL brute) est actif : se remet à zéro tout seul quand `src` change.
  const [fallbackSrc, setFallbackSrc] = useState<string | null>(null);
  const unoptimized = !optimizable || fallbackSrc === src;
  const { width, height } = DIMENSIONS[kind];

  const latest = useRef({ src, optimizable, onError });
  useEffect(() => {
    latest.current = { src, optimizable, onError };
  });
  // Erreurs vues pour un `src` (écrit dans le seul gestionnaire d'événement).
  const seen = useRef({ src, count: 0 });

  const handleError = useCallback(() => {
    const current = latest.current;
    if (seen.current.src !== current.src) seen.current = { src: current.src, count: 0 };
    seen.current.count += 1;
    // Art optimisé : 1er error = repli sur l'URL brute, 2e = rapport au parent. Sinon (décor, URL non
    // optimisée) le 1er error est déjà un échec de l'URL brute. Au-delà : plus rien (et aucun rendu).
    if (current.optimizable && seen.current.count === 1) setFallbackSrc(current.src);
    if (seen.current.count === (current.optimizable ? 2 : 1)) current.onError?.();
  }, []);

  return (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={height}
      sizes={sizes}
      quality={CARD_IMAGE_QUALITY}
      unoptimized={unoptimized}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      className={className}
      aria-hidden={ariaHidden}
      onError={handleError}
    />
  );
}
