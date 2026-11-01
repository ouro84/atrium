import { getImageProps } from 'next/image';
import { CARD_ART_SIZE, CARD_IMAGE_QUALITY } from '@/lib/card-image-sizes';

// Helper de test partagé (issue #154, PR 2) : l'URL qu'`<Image>` met dans `src` pour une illustration ou un
// détourage de carte, telle que `CardImage` la demande (même largeur/hauteur, même qualité, même `sizes`).
// Passe par `getImageProps` de `next/image` : même chargeur et même configuration par défaut qu'en Vitest/jsdom,
// donc l'URL d'optimisation attendue n'est jamais recopiée à la main.
export function optimizedSrc(url: string, sizes: string, quality: number = CARD_IMAGE_QUALITY): string {
  return getImageProps({
    src: url,
    alt: '',
    width: CARD_ART_SIZE.width,
    height: CARD_ART_SIZE.height,
    quality,
    sizes,
  }).props.src;
}

/**
 * Valeur de `src` d'une `<img>` rendue par `CardImage`, sans l'origine de la page : `<Image onError>` réécrit
 * `img.src = img.src` au montage, ce qui résout une URL relative contre l'origine de jsdom
 * (`/decors/x.webp` → `http://localhost:3000/decors/x.webp`). Les URL déjà absolues d'un autre hôte ne changent pas.
 */
export function imgSrc(el: Element | null | undefined): string | null {
  const raw = el?.getAttribute('src');
  if (raw == null) return null;
  const origin = window.location.origin;
  return raw.startsWith(`${origin}/`) ? raw.slice(origin.length) : raw;
}
