'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import styles from './ToastProvider.module.css';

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
// Salles 0b : tuile inversée (encre `ink`, texte `void`), action soulignée en `void` (le pourpre
// serait illisible sur l'encre), entrée `toast-in` (ToastProvider.module.css).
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

  // Valeur STABLE (issue #155) : `mounted` passe de false à true juste après l'hydratation et
  // re-rend ce fournisseur. Un objet neuf à chaque rendu serait un changement de contexte, que
  // React propage à toute frontière Suspense encore déshydratée en dessous (le loading.tsx de la
  // salle) : en attente de révélation, React l'abandonne et rend la page côté client, pendant que
  // la copie serveur reste dans le `<div hidden id="S:0">` jusqu'à la révélation (jusqu'à 300 ms) :
  // chaque texte de la salle existe alors deux fois dans le DOM et l'hydratation est perdue.
  const value = useMemo(() => ({ showToast }), [showToast]);

  function handleBlur(e: FocusEvent<HTMLDivElement>) {
    // Le focus reste dans le toast (d'un bouton à l'autre) : toujours en pause.
    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
    focusedRef.current = false;
    resumeTimer();
  }

  return (
    <ToastContext.Provider value={value}>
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
                  className={`pointer-events-auto flex min-h-[52px] w-full items-center gap-3 rounded-md bg-ink py-1 pr-1.5 pl-4 text-sm text-void shadow-[0_16px_30px_-14px_var(--color-mat-shadow-deep)] ${styles.toast}`}
                >
                  <span className="flex-1 text-left leading-snug">{toast.message}</span>
                  {toast.action && (
                    <Button
                      variant="quiet"
                      className="text-void! underline underline-offset-[3px] hover:bg-void/10! hover:text-void! focus-visible:outline-void!"
                      onClick={() => {
                        const action = toast.action;
                        dismiss();
                        action?.onClick();
                      }}
                    >
                      {toast.action.label}
                    </Button>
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
