// app/dev/holo-spike/page.tsx
// Page de dev — jamais servie en prod (même garde que card-lab). Harnais isolé
// pour le spike de faisabilité WebGL (voir le plan) : mesure la couche
// HolographicOverlay seule, sans CardBase/Supabase, avant tout contact avec
// CardInspector en prod.
import { notFound } from 'next/navigation';
import { HoloSpikeClient } from '@/components/dev/HoloSpikeClient';

export default function HoloSpikePage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <HoloSpikeClient />;
}
