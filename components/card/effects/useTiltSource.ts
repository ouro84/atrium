// components/card/effects/useTiltSource.ts
// Source de tilt unique : pointeur (desktop) + deviceorientation (mobile,
// gyroscope, permission iOS gérée séparément par l'appelant via
// isGyroscopePermissionRequired/requestGyroscopePermission). Lissage par
// interpolation simple vers la cible à chaque frame (pas de dépendance
// supplémentaire pour un vrai spring physique — suffisant pour éviter le
// suivi 1:1 mécanique qui donnait l'impression de gadget sur le tilt CSS
// précédent, cf. DESIGN.md §4).
'use client';

import { useEffect, useRef } from 'react';

export interface TiltValue {
  x: number; // -1..1
  y: number; // -1..1
}

const SMOOTHING = 0.15;
const MAX_TILT_DEG = 20; // plage device orientation considérée pour normaliser -1..1

export function useTiltSource(elementRef: React.RefObject<HTMLElement | null>) {
  const target = useRef<TiltValue>({ x: 0, y: 0 });
  const current = useRef<TiltValue>({ x: 0, y: 0 });
  const orientationHandlerRef = useRef<((e: DeviceOrientationEvent) => void) | null>(null);

  useEffect(() => {
    const el = elementRef.current;
    if (!el) return;

    function handlePointerMove(e: PointerEvent) {
      const rect = el!.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width; // 0..1
      const py = (e.clientY - rect.top) / rect.height;
      target.current = { x: px * 2 - 1, y: py * 2 - 1 };
    }

    function handlePointerLeave() {
      target.current = { x: 0, y: 0 };
    }

    el.addEventListener('pointermove', handlePointerMove);
    el.addEventListener('pointerleave', handlePointerLeave);

    // Android/desktop : deviceorientation ne demande aucune permission,
    // on peut l'attacher directement. iOS 13+ passe par attachGyroscope()
    // (appelé après un requestGyroscopePermission() réussi, sur un geste
    // utilisateur — voir CardInspector).
    if (!isGyroscopePermissionRequired()) {
      attachGyroscope();
    }

    return () => {
      el.removeEventListener('pointermove', handlePointerMove);
      el.removeEventListener('pointerleave', handlePointerLeave);
      detachGyroscope();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elementRef]);

  function attachGyroscope() {
    if (orientationHandlerRef.current) return;
    function handleOrientation(e: DeviceOrientationEvent) {
      if (e.beta == null || e.gamma == null) return;
      const x = Math.max(-1, Math.min(1, e.gamma / MAX_TILT_DEG));
      const y = Math.max(-1, Math.min(1, (e.beta - 45) / MAX_TILT_DEG));
      target.current = { x, y };
    }
    orientationHandlerRef.current = handleOrientation;
    window.addEventListener('deviceorientation', handleOrientation);
  }

  function detachGyroscope() {
    if (!orientationHandlerRef.current) return;
    window.removeEventListener('deviceorientation', orientationHandlerRef.current);
    orientationHandlerRef.current = null;
  }

  function readSmoothed(): TiltValue {
    current.current = {
      x: current.current.x + (target.current.x - current.current.x) * SMOOTHING,
      y: current.current.y + (target.current.y - current.current.y) * SMOOTHING,
    };
    return current.current;
  }

  return { readSmoothed, attachGyroscope };
}

export function isGyroscopePermissionRequired(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { DeviceOrientationEvent?: { requestPermission?: unknown } }).DeviceOrientationEvent
      ?.requestPermission === 'function'
  );
}

export async function requestGyroscopePermission(): Promise<boolean> {
  try {
    const DOE = (window as unknown as { DeviceOrientationEvent: { requestPermission: () => Promise<string> } })
      .DeviceOrientationEvent;
    const result = await DOE.requestPermission();
    return result === 'granted';
  } catch {
    return false;
  }
}
