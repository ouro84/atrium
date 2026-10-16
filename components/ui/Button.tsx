// components/ui/Button.tsx
// Primitive de bouton (issue #187) : une seule taille (44 px), quatre variantes.
// `buttonClasses()` est pur et sert aussi aux `Link` stylés en bouton.
import type { ButtonHTMLAttributes, Ref } from 'react';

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
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50';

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
  return [BASE, variantClasses, fullWidth ? 'w-full' : '', className ?? ''].filter(Boolean).join(' ');
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  ButtonStyleOptions & { ref?: Ref<HTMLButtonElement> };

/** `type="button"` par défaut : un bouton sans `type` dans un formulaire ne doit jamais soumettre. */
export function Button({ variant, tone, fullWidth, className, type = 'button', ref, ...rest }: ButtonProps) {
  return <button ref={ref} type={type} className={buttonClasses({ variant, tone, fullWidth, className })} {...rest} />;
}
