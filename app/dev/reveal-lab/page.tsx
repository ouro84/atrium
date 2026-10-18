// app/dev/reveal-lab/page.tsx
// Page de dev — jamais servie en prod (même garde que /dev/card-lab). Rejoue la
// scène du reveal de l'Atelier (#194) avec une carte en mémoire et des délais
// simulés, sans Supabase, sans LLM ni quota.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RevealLabClient } from '@/components/dev/RevealLabClient';

export const metadata: Metadata = { title: 'Reveal Lab' };

export default function RevealLabPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <RevealLabClient />;
}
