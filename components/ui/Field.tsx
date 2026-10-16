// components/ui/Field.tsx
// Primitives de champ (issue #187) : `Field` relie label, aide et erreur au
// contrôle ; `Input`, `Select`, `Textarea` ont une seule densité (44 px) et
// passent à 16 px sous `md` (pas de zoom iOS à la mise au point) ; `CheckboxField`
// garde une case de 16 px dans une zone de tap de 44 px.
import { useId } from 'react';
import type {
  InputHTMLAttributes,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

export type FieldTone = 'surface' | 'inline';

export interface FieldControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id?: string;
  labelClassName?: string;
  children: (control: FieldControlProps) => ReactNode;
}

const DEFAULT_LABEL_CLASS = 'font-display text-xs font-medium uppercase tracking-wider text-muted';

export function Field({ label, hint, error, id, labelClassName, children }: FieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ');

  const control: FieldControlProps = { id: fieldId };
  if (describedBy) control['aria-describedby'] = describedBy;
  if (error) control['aria-invalid'] = true;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className={labelClassName ?? DEFAULT_LABEL_CLASS}>
        {label}
      </label>
      {children(control)}
      {hint && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

const CONTROL_BASE =
  'min-h-11 w-full rounded-md border border-border-input px-3 text-base text-ink md:text-sm focus:border-primary focus:outline-none disabled:opacity-50 read-only:opacity-60';

function controlClasses(tone: FieldTone, extra?: string, className?: string): string {
  return [CONTROL_BASE, tone === 'inline' ? 'bg-void' : 'bg-surface', extra ?? '', className ?? '']
    .filter(Boolean)
    .join(' ');
}

export function Input({
  tone = 'surface',
  className,
  ref,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { tone?: FieldTone; ref?: Ref<HTMLInputElement> }) {
  return <input ref={ref} className={controlClasses(tone, undefined, className)} {...rest} />;
}

export function Select({
  tone = 'surface',
  className,
  ref,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { tone?: FieldTone; ref?: Ref<HTMLSelectElement> }) {
  return <select ref={ref} className={controlClasses(tone, undefined, className)} {...rest} />;
}

export function Textarea({
  tone = 'surface',
  className,
  ref,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { tone?: FieldTone; ref?: Ref<HTMLTextAreaElement> }) {
  return <textarea ref={ref} className={controlClasses(tone, 'py-2', className)} {...rest} />;
}

export function CheckboxField({
  label,
  labelClassName,
  className,
  ref,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: ReactNode;
  labelClassName?: string;
  ref?: Ref<HTMLInputElement>;
}) {
  return (
    <label className={['inline-flex min-h-11 cursor-pointer items-center gap-3', labelClassName ?? ''].filter(Boolean).join(' ')}>
      <input
        ref={ref}
        type="checkbox"
        className={['h-4 w-4 rounded border-border-input accent-primary', className ?? ''].filter(Boolean).join(' ')}
        {...rest}
      />
      {label}
    </label>
  );
}
