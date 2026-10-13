'use client';

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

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

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; action?: ToastAction } | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, options?: ToastOptions) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setToast({ message, action: options?.action });
    timeoutRef.current = setTimeout(() => setToast(null), options?.durationMs ?? TOAST_DURATION_MS);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-[var(--z-toast)] flex -translate-x-1/2 items-center gap-2 rounded-md border border-surface-raised bg-surface px-4 py-2 text-sm text-ink shadow-lg"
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
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast doit être utilisé sous ToastProvider');
  return ctx;
}
