import Link from 'next/link';
import { buttonClasses } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-xl font-semibold text-ink">Salle introuvable</h1>
      <p className="text-sm text-muted">Cette page n&apos;existe pas ou a été déplacée.</p>
      <Link href="/exposition" className={buttonClasses()}>
        Retour à l&apos;Exposition
      </Link>
    </div>
  );
}
