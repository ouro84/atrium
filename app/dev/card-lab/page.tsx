// app/dev/card-lab/page.tsx
// Page de dev — jamais servie en prod (voir garde ci-dessous, même pattern que
// GENERATE_MOCK_MODE dans app/api/generate/route.ts). Matrice statique type × rareté
// (24 cartes + 6 petites), éclairage jour/nuit, stade, statut et illustration au choix
// (#153), pour juger le recto sans dépendre de Supabase ni de LLM.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CardLabClient } from '@/components/dev/CardLabClient';

export const metadata: Metadata = { title: 'Card Lab' };

export default function CardLabPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <CardLabClient />;
}
