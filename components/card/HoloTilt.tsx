'use client';

// components/card/HoloTilt.tsx
// Enveloppe le recto de CardInspector (UR/LR uniquement) — pilote le tilt réel
// (souris desktop + gyroscope mobile, gère elle-même la permission iOS 13+)
// via react-parallax-tilt, et pose --pointer-x/--pointer-y en style inline sur
// un wrapper interne, consommées par .richHolo/.richHoloSupreme::before
// (CardBase.module.css) pour le reflet arc-en-ciel. Repli sur cette méthode
// (au lieu d'un shader WebGL) après un spike de faisabilité qui n'a pas tenu
// le seuil de fluidité mobile — voir le plan de refonte visuelle.
import { useRef } from 'react';
import Tilt from 'react-parallax-tilt';

export function HoloTilt({ children }: { children: React.ReactNode }) {
  const innerRef = useRef<HTMLDivElement>(null);

  function handleMove({
    tiltAngleXPercentage,
    tiltAngleYPercentage,
  }: {
    tiltAngleXPercentage: number;
    tiltAngleYPercentage: number;
  }) {
    const el = innerRef.current;
    if (!el) return;
    // tiltAngleX/YPercentage ∈ [-100, 100] — recentré sur 0-100% pour
    // background-position (50% = repos, au centre de la carte).
    el.style.setProperty('--pointer-x', `${50 + tiltAngleYPercentage / 2}%`);
    el.style.setProperty('--pointer-y', `${50 + tiltAngleXPercentage / 2}%`);
    // --holo-interact pilote l'opacité du calque foil (::before) : 0 au repos,
    // 1 dès qu'on incline. Sans ce gate, l'aperçu STATIQUE du tiroir (pas de
    // HoloTilt monté → var jamais posée → 0) afficherait tout le motif à plat,
    // "n'importe quoi" (feedback). Au repos seul le balayage diagonal joue.
    el.style.setProperty('--holo-interact', '1');
  }

  function handleLeave() {
    const el = innerRef.current;
    if (!el) return;
    el.style.setProperty('--pointer-x', '50%');
    el.style.setProperty('--pointer-y', '50%');
    el.style.setProperty('--holo-interact', '0');
  }

  return (
    <Tilt
      tiltMaxAngleX={9}
      tiltMaxAngleY={9}
      glareEnable={false}
      gyroscope
      transitionSpeed={1200}
      onMove={handleMove}
      onLeave={handleLeave}
      style={{ transformStyle: 'preserve-3d' }}
    >
      <div ref={innerRef}>{children}</div>
    </Tilt>
  );
}
