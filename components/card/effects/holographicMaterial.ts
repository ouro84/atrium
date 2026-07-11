// components/card/effects/holographicMaterial.ts
// Shader vendorisé (pas la lib ektogamat/threejs-holographic-material entière
// — trop de surface pour ce qu'on utilise réellement : un Fresnel teinté
// type+or). L'irisation vient de la physique réelle du Fresnel (intensité qui
// monte avec l'angle entre la normale et la caméra) : incliner le mesh change
// le résultat sans qu'aucune couche CSS n'ait à "faire semblant" de suivre un
// pointeur — c'est le tilt lui-même qui pilote l'effet.
import * as THREE from 'three';

const vertexShader = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPosition;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uGold;
  uniform float uGoldMix;
  uniform float uTime;
  uniform float uOpacity;

  varying vec3 vNormal;
  varying vec3 vViewPosition;

  void main() {
    vec3 viewDir = normalize(vViewPosition);
    // Amplifié ×4 avant le pow : un tilt de ±12° (MAX_ROTATION côté JS) ne
    // fait varier dot(normal,vue) que de quelques %, un exposant "physique"
    // (2.5+) rendrait l'effet quasi invisible sur une plage de rotation aussi
    // modeste (constaté : rendu blanc/plat sans ce gain — la courbe Fresnel
    // "pure" est calibrée pour de grands angles, pas un tilt de carte à main).
    float raw = 1.0 - max(dot(normalize(vNormal), viewDir), 0.0);
    float fresnel = pow(clamp(raw * 4.0, 0.0, 1.0), 1.4);

    vec3 base = mix(uColor, uGold, uGoldMix);

    // Léger balayage diagonal, amplitude faible — un détail secondaire, pas le
    // porteur principal de l'effet (c'est le Fresnel qui fait le gros du travail).
    float scan = sin((gl_FragCoord.x + gl_FragCoord.y) * 0.045 + uTime * 1.2) * 0.06;

    vec3 color = base * fresnel + base * scan * fresnel;
    float alpha = fresnel * uOpacity;

    gl_FragColor = vec4(color, alpha);
  }
`;

export type HolographicTier = 'holo' | 'holo-supreme';

// THREE.Color ne comprend pas oklch() nativement (setStyle ne gère que
// rgb/hsl/hex/keywords). Deux pièges constatés en cascade à l'implémentation :
// (1) `canvas.fillStyle = 'oklch(...)'` ACCEPTE la valeur mais son getter la
// renvoie VERBATIM ("oklch(...)", jamais normalisée en rgb()) ; (2)
// `getComputedStyle(el).color` fait EXACTEMENT la même chose — la sérialisation
// CSS Color 4 conserve l'espace colorimétrique d'origine, elle ne force plus
// systématiquement le sRGB. Dans les deux cas THREE.Color échoue silencieusement
// et retombe sur son blanc par défaut (rendu observé : plan entièrement blanc).
// Seule méthode fiable : peindre réellement un pixel et LIRE sa valeur rendue
// (`getImageData`) — ça donne du sRGB 0-255 quel que soit l'espace d'entrée,
// puisque c'est la couleur effectivement affichée qui est lue, pas une
// sérialisation de chaîne.
function cssColorToThree(css: string): THREE.Color {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.Color(0x808080);
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return new THREE.Color(r / 255, g / 255, b / 255);
}

const GOLD_CSS = 'oklch(0.55 0.18 55)';

export function createHolographicMaterial(typeColorCss: string, tier: HolographicTier): THREE.ShaderMaterial {
  const color = cssColorToThree(typeColorCss);
  const gold = cssColorToThree(GOLD_CSS);
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: color },
      uGold: { value: gold },
      uGoldMix: { value: tier === 'holo-supreme' ? 0.5 : 0.15 },
      uTime: { value: 0 },
      uOpacity: { value: tier === 'holo-supreme' ? 0.9 : 0.65 },
    },
  });
}
