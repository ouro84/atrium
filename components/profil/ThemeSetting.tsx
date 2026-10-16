// components/profil/ThemeSetting.tsx
'use client';

import { useState, useTransition } from 'react';
import { setTheme } from '@/lib/theme-actions';
import { applyTheme, type Theme } from '@/lib/theme';

const OPTIONS: readonly { value: Theme; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'light', label: 'Jour' },
  { value: 'dark', label: 'Nuit' },
];

const ERROR_MESSAGE = "Impossible d'enregistrer ton choix — réessaie.";

/**
 * Réglage Auto / Jour / Nuit (issue #185, PR D). Au clic : applique le thème
 * immédiatement côté client (`data-theme`, sans rechargement), puis mémorise le
 * choix dans un cookie via une Server Action. Échec : retour au thème précédent
 * et message `role="alert"`. L'état actif se lit aussi sans la couleur (coche +
 * `aria-pressed`).
 */
export function ThemeSetting({ initialTheme }: { initialTheme: Theme }) {
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function choose(next: Theme) {
    if (next === theme) return;
    const previous = theme;
    setError(null);
    setThemeState(next);
    applyTheme(next);

    startTransition(async () => {
      let message: string | null = null;
      try {
        const result = await setTheme(next);
        if (result.error) message = ERROR_MESSAGE;
      } catch (err) {
        console.error('[ThemeSetting]', err);
        message = ERROR_MESSAGE;
      }
      if (message) {
        setThemeState(previous);
        applyTheme(previous);
        setError(message);
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Auto suit le réglage de ton appareil. Le choix est mémorisé sur cet appareil.
      </p>
      <div role="group" aria-label="Thème" aria-busy={isPending} className="flex max-w-md gap-2">
        {OPTIONS.map(({ value, label }) => {
          const active = theme === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => choose(value)}
              disabled={isPending}
              className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-semibold transition-colors disabled:opacity-50 ${
                active
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-border-input bg-surface text-ink hover:border-primary'
              }`}
            >
              {active && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
              {label}
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
