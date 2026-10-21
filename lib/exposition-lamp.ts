// lib/exposition-lamp.ts
// Projecteurs de l'Exposition (#190) : visée propre à chaque carte et respiration des couronnes.
// Module PUR : aucun import serveur, utilisable côté client comme côté serveur.
import { fnv1a, mulberry32 } from '@/lib/texture-placement';

export interface LampAim {
  /** Décalage horizontal du faisceau, en px, entier dans [-8, 8]. */
  lx: number;
  /** Échelle du faisceau, dans [0.95, 1.05]. */
  ls: number;
  /** Puissance du faisceau, dans [0.84, 1]. */
  lo: number;
}

const round3 = (n: number): number => Math.round(n * 1000) / 1000;

/** Visée, ouverture et puissance du projecteur d'une carte, tirées de son identifiant. */
export function lampAim(id: string): LampAim {
  const rand = mulberry32(fnv1a(`lamp-${id}`));
  const r1 = rand();
  const r2 = rand();
  const r3 = rand();
  return {
    lx: Math.round((r1 - 0.5) * 16),
    ls: round3(0.95 + r2 * 0.1),
    lo: round3(0.84 + r3 * 0.16),
  };
}

/** Variables CSS de la visée (`--lx`, `--ls`, `--lo`), lues par Lamp.module.css. */
export function lampStyle(id: string): Record<'--lx' | '--ls' | '--lo', string> {
  const { lx, ls, lo } = lampAim(id);
  return { '--lx': `${lx}px`, '--ls': String(ls), '--lo': String(lo) };
}

export interface Breath {
  /** Durée du mouvement principal, en secondes. */
  period: number;
  /** Délai négatif, en secondes : la couronne démarre en milieu de course. */
  delay: number;
  /** Vrai si la couronne respire aussi la nuit sur bureau (trois sur cinq : budget d'idle). */
  night: boolean;
}

/** Périodes (s) des cinq emplacements : premières entre elles en dixièmes de seconde, jamais de point mort commun. */
export const BREATH_PERIODS: readonly number[] = [7.3, 8.9, 7.9, 9.7, 8.3];

const BREATH_DELAYS: readonly number[] = [-1.1, -4.2, -2.7, -6, -3.3];

/** Respiration de la couronne du i-ème emplacement (modulo 5). */
export function breathFor(index: number): Breath {
  const i = ((index % BREATH_PERIODS.length) + BREATH_PERIODS.length) % BREATH_PERIODS.length;
  return { period: BREATH_PERIODS[i], delay: BREATH_DELAYS[i], night: i % 2 === 0 };
}
