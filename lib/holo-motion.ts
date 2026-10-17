// Moteur du holo des cartes (issue #153, PR b) : ressort, variables dérivées du
// pointeur et trajectoire de démonstration. Pur et sans DOM : le hook
// `components/card/useHoloMotion.ts` l'orchestre et écrit les variables CSS.
// Formules transposées de la maquette validée (classe Spring, apply(), Lissajous).

/**
 * Où vit le holo :
 * - `static` : grille, aucun écouteur ni animation (reflet figé en CSS) ;
 * - `demo` : une démonstration à l'ouverture (reveal de l'Atelier) ;
 * - `demo-repeat` : démonstration à l'ouverture puis toutes les 10 s (aperçu de l'inspecteur) ;
 * - `interactive` : démonstration puis le reflet suit le pointeur (plein écran).
 */
export type HoloMode = 'static' | 'demo' | 'demo-repeat' | 'interactive';

export const HOLO = {
  /** Opacité des effets au repos, après une démonstration ou en mouvement réduit. */
  REST_OPACITY: 0.28,
  /** Durée de la trajectoire de démonstration. */
  DEMO_MS: 3200,
  /** Délai entre le montage et la première démonstration. */
  DEMO_DELAY_MS: 600,
  /** Délai entre la fin d'une démonstration et la suivante (`demo-repeat`). */
  REPEAT_GAP_MS: 10000,
  /** Délai entre la sortie du pointeur et le retour au repos (`interactive`). */
  LEAVE_DELAY_MS: 500,
  /** Ressort qui suit le pointeur. */
  FOLLOW: { k: 0.066, d: 0.25 },
  /** Ressort du retour lent au repos. */
  RETURN: { k: 0.01, d: 0.06 },
  /** Ressort pendant la démonstration. */
  DEMO: { k: 0.08, d: 0.3 },
} as const;

const EPSILON = 1e-4;
const SUBSTEP_MS = 1000 / 60;
const MAX_DT_MS = 100;

/** Ressort amorti : `velocity = (velocity + (target - value) * k) * (1 - d)`. */
export class Spring {
  value: number;
  target: number;
  velocity = 0;
  k: number;
  d: number;

  constructor(value: number, k: number, d: number) {
    this.value = value;
    this.target = value;
    this.k = k;
    this.d = d;
  }

  private carry = 0;

  /**
   * Avance de `dtMs` millisecondes, indépendamment de la cadence d'affichage : le temps
   * est intégré en sous-pas fixes de 1000/60 ms (`k` et `d` sont calibrés pour 60 i/s),
   * avec `dtMs` borné à 100 ms (onglet qui revient, gros saut). Le reste d'un sous-pas
   * s'accumule d'un appel au suivant. Renvoie `true` tant que le ressort n'est pas stable.
   */
  step(dtMs: number): boolean {
    this.carry += Math.min(Math.max(dtMs, 0), MAX_DT_MS);
    while (this.carry >= SUBSTEP_MS - 1e-6) {
      this.carry -= SUBSTEP_MS;
      this.velocity = (this.velocity + (this.target - this.value) * this.k) * (1 - this.d);
      this.value += this.velocity;
    }
    if (this.carry < 0) this.carry = 0;
    return Math.abs(this.velocity) > EPSILON || Math.abs(this.target - this.value) > EPSILON;
  }
}

export type HoloVarName = '--px' | '--py' | '--bx' | '--by' | '--fc' | '--op' | '--rx' | '--ry';

// Entier si entier, sinon 2 décimales : `50%`, `33.33%`.
const pct = (n: number): string => `${Number(n.toFixed(2))}%`;
// Jamais « -0.00deg » : un angle négligeable s'écrit 0.00.
const deg = (n: number): string => {
  const s = n.toFixed(2);
  return `${s === '-0.00' ? '0.00' : s}deg`;
};

/**
 * Variables CSS dérivées de la position du pointeur (`x`, `y` en %, 0-100) et de
 * l'opacité des effets (0-1) :
 * - `--px/--py` : position du reflet ;
 * - `--bx/--by` : fonds en parallaxe compressée (37 + 26 % de `x`, 33 + 34 % de `y`) ;
 * - `--fc` : distance au centre, plafonnée à 1 ;
 * - `--op` : opacité des effets ;
 * - `--rx/--ry` : inclinaison (≈ ±14° dans un coin).
 */
export function holoVars(x: number, y: number, opacity: number): Record<HoloVarName, string> {
  const dx = x - 50;
  const dy = y - 50;
  return {
    '--px': pct(x),
    '--py': pct(y),
    '--bx': pct(37 + (x / 100) * 26),
    '--by': pct(33 + (y / 100) * 34),
    '--fc': Math.min(1, Math.hypot(dx, dy) / 50).toFixed(3),
    '--op': opacity.toFixed(3),
    '--rx': deg(dx / 3.5),
    '--ry': deg(-dy / 3.5),
  };
}

/** Cible de la démonstration à l'instant `t` ∈ [0, 1] : Lissajous qui part du centre et y revient. */
export function demoTarget(t: number): { x: number; y: number; op: number } {
  const env = Math.sin(Math.PI * t);
  return {
    x: 50 + 38 * env * Math.sin(3 * Math.PI * t),
    y: 50 + 30 * env * Math.sin(2 * Math.PI * t + 0.6),
    op: 0.25 + 0.75 * env,
  };
}
