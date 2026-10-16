import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-xl font-semibold text-ink">Salle introuvable</h1>
      <p className="text-sm text-muted">Cette page n&apos;existe pas ou a été déplacée.</p>
      <Link
        href="/exposition"
        className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90"
      >
        Retour à l&apos;Exposition
      </Link>
    </div>
  );
}
