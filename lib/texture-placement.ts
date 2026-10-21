// Placement déterministe d'une texture dans un cadre (issue #186) : à partir d'un
// identifiant (titre de salle, id de carte…), tire position, échelle et rotation
// pour que deux éléments n'affichent pas la même portion de la même texture.
// Module PUR : aucun import serveur, utilisable côté client comme côté serveur.

export interface TexturePlacement {
  /** Décalage horizontal, en % dans [0, 100). */
  x: number;
  /** Décalage vertical, en % dans [0, 100). */
  y: number;
  /** Échelle de la texture, en % dans [180, 260]. */
  scale: number;
  /** Rotation, en degrés dans [0, 360). */
  rotate: number;
}

/** Hash FNV-1a 32 bits d'une chaîne. */
export function fnv1a(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** PRNG mulberry32 : renvoie des flottants dans [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

export function texturePlacement(id: string): TexturePlacement {
  const rand = mulberry32(fnv1a(id));
  // Math.min : l'arrondi à 1 décimale ne doit jamais atteindre la borne exclue.
  return {
    x: Math.min(99.9, round1(rand() * 100)),
    y: Math.min(99.9, round1(rand() * 100)),
    scale: round1(180 + rand() * 80),
    rotate: Math.min(359.9, round1(rand() * 360)),
  };
}

export function texturePlacementStyle(
  id: string,
): Record<'--tex-x' | '--tex-y' | '--tex-scale' | '--tex-rotate', string> {
  const p = texturePlacement(id);
  return {
    '--tex-x': `${p.x}%`,
    '--tex-y': `${p.y}%`,
    '--tex-scale': `${p.scale}%`,
    '--tex-rotate': `${p.rotate}deg`,
  };
}
