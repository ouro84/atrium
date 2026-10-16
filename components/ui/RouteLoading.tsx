// components/ui/RouteLoading.tsx
// État de chargement partagé des salles (loading.tsx, issue #187).
import { Logo } from './Logo';

export function RouteLoading() {
  return (
    <div role="status" aria-live="polite" className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6">
      <Logo size={40} className="text-primary motion-safe:animate-pulse" />
      <p className="text-sm text-muted">Chargement…</p>
    </div>
  );
}
