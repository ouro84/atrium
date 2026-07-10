'use client';

import { CardBase, CardBaseSkeleton, type CardBaseProps } from '@/components/card/CardBase';
import { useCardImagePoll } from '@/components/card/useCardImagePoll';

/**
 * Drop-in pour <CardBase> dans une grille (Exposition/Réserve) : tant qu'une
 * carte n'a pas encore d'illustration (best-effort en arrière-plan, issue #94,
 * ou skip du reveal, issue #125), affiche un skeleton et poll jusqu'à ce
 * qu'elle arrive. Ne bloque jamais indéfiniment : au timeout du poll, retombe
 * sur CardBase sans image (comportement déjà existant, inchangé).
 */
export function PendingCardArt(props: CardBaseProps) {
  const needsPoll = !props.card.image_url_base;
  const poll = useCardImagePoll(needsPoll ? props.card.id : null);

  if (!needsPoll) {
    return <CardBase {...props} />;
  }

  if (!poll.ready) {
    return <CardBaseSkeleton className={props.className} />;
  }

  return <CardBase {...props} card={poll.card ?? props.card} />;
}
