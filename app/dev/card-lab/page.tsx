// app/dev/card-lab/page.tsx
// Page de dev — jamais servie en prod (voir garde ci-dessous, même pattern que
// GENERATE_MOCK_MODE dans app/api/generate/route.ts). Grille statique de 6
// cartes fixtures (Lorem ipsum, un par type, les 4 raretés représentées) pour
// itérer sur le rendu visuel type/rareté sans dépendre de Supabase ni de LLM.
import { notFound } from 'next/navigation';
import { CardLabClient } from '@/components/dev/CardLabClient';

export default function CardLabPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <CardLabClient />;
}
