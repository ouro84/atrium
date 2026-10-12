'use client';

import { CardBase, type CardBaseProps } from '@/components/card/CardBase';
import { useCardImagePoll } from '@/components/card/useCardImagePoll';

/**
 * Drop-in pour <CardBase> dans une grille (Exposition/Réserve) : tant qu'une
 * carte n'a pas encore d'illustration (best-effort en arrière-plan, issue #94,
 * ou skip du reveal, issue #125), poll jusqu'à ce qu'elle arrive. La carte
 * reste toujours rendue en entier et cliquable : seule la zone d'art affiche
 * un état d'attente (`artPending`). Un skeleton plein masquait nom/détails et
 * bloquait le clic pendant tout le poll, à chaque visite, pour une carte dont
 * la génération d'image avait définitivement échoué.
 */
export function PendingCardArt(props: CardBaseProps) {
  const needsPoll = !props.card.image_url_base;
  const poll = useCardImagePoll(needsPoll ? props.card.id : null);

  if (!needsPoll) {
    return <CardBase {...props} />;
  }

  return <CardBase {...props} card={poll.card ?? props.card} artPending={!poll.ready} />;
}
