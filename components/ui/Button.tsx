// components/ui/Button.tsx
// Primitive de bouton (issue #187) : une seule taille (44 px), quatre variantes.
// `buttonClasses()` est pur et sert aussi aux `Link` stylés en bouton (un `Link` n'a pas d'état
// indisponible). L'état indisponible (disabled hors aria-busy, aria-disabled="true") est dessiné
// par Button.module.css (salles 0b), jamais par une opacité.
import type { ButtonHTMLAttributes, Ref } from 'react';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'quiet';
/** Ton d'un bouton `quiet` (ignoré pour les autres variantes). */
export type ButtonTone = 'neutral' | 'primary' | 'danger';

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  tone?: ButtonTone;
  fullWidth?: boolean;
  className?: string;
}

const BASE =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

const VARIANT_CLASSES: Record<Exclude<ButtonVariant, 'quiet'>, string> = {
  primary: 'bg-primary text-on-primary hover:opacity-90',
  secondary: 'border border-surface-raised text-ink hover:bg-surface-raised',
  danger: 'bg-danger text-on-danger hover:opacity-90',
};

const QUIET_TONE_CLASSES: Record<ButtonTone, string> = {
  neutral: 'text-muted hover:bg-surface-raised hover:text-ink',
  primary: 'text-primary hover:bg-primary/10',
  danger: 'text-muted hover:bg-danger/10 hover:text-danger',
};

export function buttonClasses({
  variant = 'primary',
  tone = 'neutral',
  fullWidth = false,
  className,
}: ButtonStyleOptions = {}): string {
  const variantClasses = variant === 'quiet' ? QUIET_TONE_CLASSES[tone] : VARIANT_CLASSES[variant];
  return [styles.button, BASE, variantClasses, fullWidth ? 'w-full' : '', className ?? ''].filter(Boolean).join(' ');
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  ButtonStyleOptions & {
    ref?: Ref<HTMLButtonElement>;
    /**
     * Cadenas décoratif avant le libellé (`data-locked`), ex. « Exposer » quand l'Exposition est
     * pleine. Ne désactive rien : l'appelant garde `disabled` ou `aria-disabled` et sa garde.
     */
    locked?: boolean;
  };

/** Cadenas au trait, 16 px, à la couleur du texte ; masqué aux technologies d'assistance. */
function LockIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={styles.lock}
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="7" width="10" height="7" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

/** `type="button"` par défaut : un bouton sans `type` dans un formulaire ne doit jamais soumettre. */
export function Button({ variant, tone, fullWidth, className, type = 'button', ref, locked = false, children, ...rest }: ButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClasses({ variant, tone, fullWidth, className })}
      data-locked={locked ? '' : undefined}
      {...rest}
    >
      {locked && <LockIcon />}
      {children}
    </button>
  );
}
