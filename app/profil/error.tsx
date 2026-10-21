'use client';

import { ProfilError } from '@/components/profil/ProfilError';

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ProfilError {...props} />;
}
