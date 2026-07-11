'use client';

// components/card/effects/HolographicOverlay.tsx
// Canvas WebGL transparent posé EN OVERLAY au-dessus de la carte DOM (jamais
// une réécriture de la carte en WebGL — texte/layout restent en DOM/CSS, seul
// l'effet lumineux est ici). Spike de faisabilité (voir le plan) : si ce n'est
// pas fluide sur mobile réel, on se rabat sur la méthode CSS multi-couches.
import { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createHolographicMaterial, type HolographicTier } from './holographicMaterial';
import { useTiltSource } from './useTiltSource';

const MAX_ROTATION = 0.22; // ~12.6°, modeste — éviter l'effet "gadget 3D" déjà rejeté une fois (grille, tilt pointeur retiré)

function HoloPlane({
  containerRef,
  typeColor,
  tier,
  paused,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  typeColor: string;
  tier: HolographicTier;
  paused: boolean;
}) {
  const { viewport } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);
  const material = useMemo(() => createHolographicMaterial(typeColor, tier), [typeColor, tier]);
  const { readSmoothed } = useTiltSource(containerRef);
  const clock = useRef(0);

  useFrame((_, delta) => {
    if (paused) return;
    clock.current += delta;
    const tilt = readSmoothed();
    if (meshRef.current) {
      meshRef.current.rotation.x = -tilt.y * MAX_ROTATION;
      meshRef.current.rotation.y = tilt.x * MAX_ROTATION;
    }
    material.uniforms.uTime.value = clock.current;
  });

  return (
    <mesh ref={meshRef} scale={[viewport.width, viewport.height, 1]}>
      <planeGeometry args={[1, 1]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

export interface HolographicOverlayProps {
  typeColor: string;
  tier: HolographicTier;
  paused?: boolean;
  reducedMotion?: boolean;
}

export function HolographicOverlay({ typeColor, tier, paused = false, reducedMotion = false }: HolographicOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
    >
      {/* Caméra perspective par défaut de r3f (fov 75, z=5) : pattern standard
          pour un plan "plein cadre" — viewport.width/height se recalcule à la
          distance z=0 automatiquement au resize, pas de zoom/frustum à la main.
          frameloop="always" (pas "demand") : le shader anime uTime en continu
          (léger scan ambiant) — un rendu "à la demande" piloté par invalidate()
          manuel n'a de sens que pour un rendu 100% statique entre interactions,
          ce qui n'est pas notre cas ici. C'est justement ce qu'on mesure dans
          le spike de perf : si "always" n'est pas fluide sur mobile réel, le
          repli est la méthode CSS, pas un mode demand mal optimisé. */}
      {/* Passe d'optimisation (spike mobile à 38.4fps/33.3ms p95, sous le seuil
          45fps/33ms) : antialias off + dpr fixe à 1 (pas [1,2], le plus gros
          coût GPU mobile vient souvent du sur-échantillonnage écran Retina/
          haute densité, pas du shader lui-même) — à re-mesurer avant de
          conclure au repli CSS. */}
      <Canvas
        gl={{ alpha: true, antialias: false }}
        frameloop={reducedMotion ? 'never' : 'always'}
        dpr={1}
      >
        <HoloPlane containerRef={containerRef} typeColor={typeColor} tier={tier} paused={paused || reducedMotion} />
      </Canvas>
    </div>
  );
}
