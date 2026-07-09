import { LOGO_PATH, LOGO_VIEW_BOX } from './logo-path';

type LogoProps = {
  size?: number;
  className?: string;
  /** true (défaut) : icône purement décorative, aria-hidden — utiliser quand un
   *  texte "Atrium" visible est déjà présent juste à côté. false : seule
   *  branding visible, expose role="img" + aria-label. */
  decorative?: boolean;
};

export function Logo({ size = 24, className, decorative = true }: LogoProps) {
  return (
    <svg
      data-testid="logo"
      width={size}
      height={size}
      viewBox={LOGO_VIEW_BOX}
      className={className}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : 'Atrium'}
    >
      <path
        d={LOGO_PATH}
        fill="currentColor"
        stroke="currentColor"
        strokeWidth={0.8}
        strokeLinejoin="round"
        fillRule="evenodd"
      />
    </svg>
  );
}
