'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  /** Bouton dans le toast (ex. « Annuler », RG-21) : le clic ferme le toast puis appelle onClick. */
  action?: ToastAction;
  durationMs?: number;
}

interface ToastContextValue {
  showToast: (message: string, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_DURATION_MS = 3000;

const subscribeNoop = () => () => {};

// Zone de notifications permanente (#187) : portée sur `body`, hors de l'arbre de
// l'app, donc exemptée d'`inert` (`data-dialog-exempt`, voir dialog-stack.ts) — le
// bouton « Annuler » d'un toast reste cliquable inspecteur ouvert. La live region
// `role="status"` est TOUJOURS dans le DOM (vide sans toast) : une région ajoutée
// avec son contenu n'est pas annoncée de façon fiable. `persistent` (ex. le toast
// de mise à jour) s'empile en tête, hors de la live region.
// Bas d'écran : `--app-bottom-inset` (barre d'onglets mobile, #189) ; repli à 0.
export function ToastProvider({ children, persistent }: { children: ReactNode; persistent?: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; action?: ToastAction } | null>(null);
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Minuteur pausable : temps restant mémorisé à la pause (survol ou focus).
  const remainingRef = useRef(0);
  const startedAtRef = useRef(0);
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    setToast(null);
  }, [clearTimer]);

  const startTimer = useCallback(
    (ms: number) => {
      clearTimer();
      remainingRef.current = ms;
      startedAtRef.current = Date.now();
      timeoutRef.current = setTimeout(() => {
        timeoutRef.current = null;
        setToast(null);
      }, ms);
    },
    [clearTimer]
  );

  const pauseTimer = useCallback(() => {
    if (!timeoutRef.current) return;
    clearTimer();
    remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
  }, [clearTimer]);

  const resumeTimer = useCallback(() => {
    if (hoveredRef.current || focusedRef.current || timeoutRef.current) return;
    startTimer(remainingRef.current);
  }, [startTimer]);

  const showToast = useCallback(
    (message: string, options?: ToastOptions) => {
      hoveredRef.current = false;
      focusedRef.current = false;
      setToast({ message, action: options?.action });
      startTimer(options?.durationMs ?? TOAST_DURATION_MS);
    },
    [startTimer]
  );

  useEffect(() => clearTimer, [clearTimer]);

  function handleBlur(e: FocusEvent<HTMLDivElement>) {
    // Le focus reste dans le toast (d'un bouton à l'autre) : toujours en pause.
    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
    focusedRef.current = false;
    resumeTimer();
  }

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {mounted &&
        createPortal(
          <div
            data-dialog-exempt=""
            style={{ bottom: 'calc(var(--app-bottom-inset, 0px) + 1rem)' }}
            className="pointer-events-none fixed inset-x-4 z-[var(--z-toast)] flex flex-col gap-2 md:inset-x-auto md:left-1/2 md:w-full md:max-w-md md:-translate-x-1/2"
          >
            {/* Région permanente elle aussi : « Nouvelle version disponible » reste annoncé. */}
            {persistent !== undefined && (
              <div role="status" aria-label="Mise à jour" aria-live="polite" className="flex flex-col gap-2">
                {persistent}
              </div>
            )}
            <div
              role="status"
              aria-label="Notifications"
              aria-live="polite"
              aria-atomic="true"
              className="flex flex-col gap-2"
            >
              {toast && (
                <div
                  onMouseEnter={() => {
                    hoveredRef.current = true;
                    pauseTimer();
                  }}
                  onMouseLeave={() => {
                    hoveredRef.current = false;
                    resumeTimer();
                  }}
                  onFocus={() => {
                    focusedRef.current = true;
                    pauseTimer();
                  }}
                  onBlur={handleBlur}
                  className="pointer-events-auto flex items-center justify-center gap-2 rounded-md border border-surface-raised bg-surface px-4 py-2 text-sm text-ink shadow-lg"
                >
                  <span>{toast.message}</span>
                  {toast.action && (
                    <>
                      <span aria-hidden="true" className="text-muted">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          const action = toast.action;
                          dismiss();
                          action?.onClick();
                        }}
                        className="min-h-11 rounded-md px-2 font-semibold text-primary transition-colors hover:bg-primary/10"
                      >
                        {toast.action.label}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast doit être utilisé sous ToastProvider');
  return ctx;
}
