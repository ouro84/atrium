'use client';

import { ReserveError } from '@/components/salle/reserve/ReserveError';

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ReserveError {...props} />;
}
