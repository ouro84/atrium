'use client';

import { useState } from 'react';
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
// remis à zéro quand `src` change (patron « ajuster l'état pendant le rendu », jamais useEffect + setState).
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
  // Erreurs vues pour l'`src` courant ; remises à zéro pendant le rendu quand `src` change.
  const [errors, setErrors] = useState({ src, count: 0 });
  if (errors.src !== src) setErrors({ src, count: 0 });
  const count = errors.src === src ? errors.count : 0;

  const optimizable = kind === 'art' && isOptimizableInDev(src);
  const unoptimized = !optimizable || count >= 1;
  const { width, height } = DIMENSIONS[kind];

  function handleError() {
    setErrors({ src, count: count + 1 });
    // Art : 1er error = repli sur l'URL brute, 2e = rapport. Décor : le 1er est déjà un échec de l'URL brute.
    const reportAt = optimizable ? 2 : 1;
    if (count + 1 === reportAt) onError?.();
  }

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
