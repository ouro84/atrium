'use client';

// components/dev/HoloSpikeClient.tsx
// Harnais isolé de mesure — une seule carte factice (div, pas CardBase) avec
// HolographicOverlay monté dessus. Expose window.__holoFrameTimes (rempli par
// un rAF de page, indépendant du rendu interne r3f) pour que
// e2e/holo-perf-spike.spec.ts puisse mesurer un FPS réel sans dépendre des
// internals de @react-three/fiber.
import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { TYPE_COLORS } from '@/components/card/CardBase';

const HolographicOverlay = dynamic(
  () => import('@/components/card/effects/HolographicOverlay').then(m => m.HolographicOverlay),
  { ssr: false }
);

declare global {
  interface Window {
    __holoFrameTimes?: number[];
  }
}

export function HoloSpikeClient() {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tier, setTier] = useState<'holo' | 'holo-supreme'>('holo-supreme');
  const [typeKey, setTypeKey] = useState<keyof typeof TYPE_COLORS>('FIRE');

  useEffect(() => {
    window.__holoFrameTimes = [];
    let raf: number;
    function tick(t: number) {
      window.__holoFrameTimes!.push(t);
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <h1 className="font-display mb-2 text-xl font-semibold text-ink">Holo Spike</h1>
      <p className="mb-8 text-sm text-muted">
        Spike de faisabilité WebGL — mesure de perf isolée, absente en prod. Voir <code>e2e/holo-perf-spike.spec.ts</code>.
      </p>

      <div className="mb-6 flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-muted">
          Palier
          <select
            value={tier}
            onChange={e => setTier(e.target.value as 'holo' | 'holo-supreme')}
            className="rounded-md border border-surface-raised bg-surface px-2 py-1.5 text-sm text-ink"
          >
            <option value="holo">UR</option>
            <option value="holo-supreme">LR</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-muted">
          Type
          <select
            value={typeKey}
            onChange={e => setTypeKey(e.target.value as keyof typeof TYPE_COLORS)}
            className="rounded-md border border-surface-raised bg-surface px-2 py-1.5 text-sm text-ink"
          >
            {Object.keys(TYPE_COLORS).map(k => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
        </label>
      </div>

      <div
        ref={cardRef}
        data-testid="holo-spike-card"
        className="relative overflow-hidden rounded-[10px] border-2 border-surface-raised bg-surface"
        style={{ width: 240, aspectRatio: '5 / 7' }}
      >
        <HolographicOverlay typeColor={TYPE_COLORS[typeKey]} tier={tier} />
      </div>
    </div>
  );
}
