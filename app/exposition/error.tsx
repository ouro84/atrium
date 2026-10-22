'use client';

import { ExpositionError } from '@/components/salle/exposition/ExpositionError';

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ExpositionError {...props} />;
}
