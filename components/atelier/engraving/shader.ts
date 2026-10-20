// components/atelier/engraving/shader.ts
// Plaque gravée en WebGL (issue #194, PR b) : shader écrit à la main, sans bibliothèque.
// Port fidèle du prototype « graveur » (`artist/reveal.js`, l. 473-845) : le GLSL est copié à
// l'identique ; les fonctions lisent leur état en paramètres au lieu de l'état global `S`.

import type { Material } from '@/lib/engraving/timeline';
import type { Chip, Tool, Uniforms } from './heightmap';

export type RGB = [number, number, number];

// Teintes de la plaque, jetons résolus en sRGB 0..1.
export interface BaseColors {
  ground: RGB;
  scribe: RGB;
  copper: RGB;
  lamp: RGB;
}
export interface MatColors {
  alb: RGB;
  spec: RGB;
  inkA: RGB;
  inkB: RGB;
  chip: RGB;
  fresh: RGB;
}
// Matière de la rareté, connue avec la carte : éclairage, encres, zone du cartouche.
export interface PlateMaterial {
  m: Material;
  col: MatColors;
  split: [number, number, number, number];
}

export interface GLState {
  gl: WebGLRenderingContext;
  U: Record<string, WebGLUniformLocation | null>;
  tHM: WebGLTexture | null;
  tFull: WebGLTexture | null;
  tPon: WebGLTexture | null;
}

export const VS = `attribute vec2 aPos; varying vec2 vUv;
void main(){ vUv = vec2(aPos.x*0.5+0.5, 0.5-aPos.y*0.5); gl_Position = vec4(aPos,0.0,1.0); }`;
export const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uHM; uniform sampler2D uFull; uniform sampler2D uPonT; uniform float uMix, uGhost, uPon;
uniform vec2 uTexel; uniform float uK;
uniform float uMatter, uEp, uFilm, uInk, uWipe, uTurn, uMetal, uChipMode; uniform vec4 uSplit;
uniform vec4 uMat; uniform float uAniso, uDepth;
uniform vec3 cGround, cScribe, cCopper, cLamp, cAlb, cSpec, cInkA, cInkB, cChip, cFresh;
uniform vec3 uLampP; uniform vec2 uRake; uniform vec3 uTool; uniform vec4 uChip[6];
// Tour 8 : hachage sans sinus (Hoskins). fract(sin(x)*43758) amplifiait l'écart d'arrondi entre
// deux calculs d'un même nœud (le compilateur D3D réassocie i+1) : les cellules ne se raccordaient
// plus et le bruit se lisait en carrés à bords nets, le damier sous l'arche. Fondu quintique.
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x), f.y); }
// le décalque : sous le vernis dissous, tout le dessin du dos est déjà reporté en trait léger
vec4 samp(vec2 uv){ vec4 a = texture2D(uHM, uv); if (uMix > 0.0 || uGhost > 0.0) { vec4 f = texture2D(uFull, uv); a = mix(a, f, uMix); a.b = max(a.b, sqrt(max(1.0 - f.r, 0.0)) * uGhost * smoothstep(-0.2, 0.3, uMatter)); } return a; }
// (Tour 16 : l'épure du dos ne monte que derrière le front ; devant, elle transparaissait en
// filigrane dans le vernis assombri, la légende lue « en fantôme » sous la lisière.)
// (Tour 18 : plus de front. Le décalque monte partout dès que le dissolvant agit, dans le vernis
// encore opaque et sans l'assombrir, puis la matière vient dessous : décalque d'abord, teinte ensuite.)
float depthOf(vec4 t){ return max(1.0 - t.r, t.b * uEp * 0.5); }
float sdR(vec2 p){ vec2 q = abs(p - vec2(50.0,70.0)) - vec2(45.4,65.4); return length(max(q,0.0)) + min(max(q.x,q.y),0.0) - 4.6; }
float bev(vec2 p){ return -0.85 * (1.0 - smoothstep(0.0, 1.7, -sdR(p))); }
float hOf(vec4 t, vec2 p){ float d = depthOf(t); float b = t.g * 0.17 * (1.0 - smoothstep(0.02, 0.1, d)); return -d + b + bev(p); }
vec3 rotY(vec3 n, float c, float s){ return vec3(n.x*c + n.z*s, n.y, -n.x*s + n.z*c); }
void main(){
  vec2 uv = vUv; vec2 p = vec2(uv.x*100.0, uv.y*140.0);
  float px = 1.0/uK;
  // Tour 9 : les stries de polissage (2,4 par unité) passaient sous 3 px de période en petite
  // définition et crénelaient en tirets ; leur fréquence se replie pour garder 3 px au moins.
  float kf = clamp(uK / 7.2, 0.4, 1.0);
  float mask = 1.0 - smoothstep(-px, px, sdR(p));
  if (mask <= 0.0) { gl_FragColor = vec4(0.0); return; }
  vec4 t0 = samp(uv);
  float d = depthOf(t0);
  // gradient de Sobel sur 1,25 texel : le bord du sillon est une pente continue, plus un escalier
  // de paliers antialiasés (le « perlé » en chaîne de points des tours précédents).
  vec2 tx = uTexel * 1.25; float pq = px * 1.25;
  float h00 = hOf(samp(uv + vec2(-1.0,-1.0)*tx), p + vec2(-1.0,-1.0)*pq), h10 = hOf(samp(uv + vec2(0.0,-1.0)*tx), p + vec2(0.0,-1.0)*pq);
  float h20 = hOf(samp(uv + vec2(1.0,-1.0)*tx), p + vec2(1.0,-1.0)*pq), h01 = hOf(samp(uv + vec2(-1.0,0.0)*tx), p + vec2(-1.0,0.0)*pq);
  float h21 = hOf(samp(uv + vec2(1.0,0.0)*tx), p + vec2(1.0,0.0)*pq), h02 = hOf(samp(uv + vec2(-1.0,1.0)*tx), p + vec2(-1.0,1.0)*pq);
  float h12 = hOf(samp(uv + vec2(0.0,1.0)*tx), p + vec2(0.0,1.0)*pq), h22 = hOf(samp(uv + vec2(1.0,1.0)*tx), p + vec2(1.0,1.0)*pq);
  float hx = ((h20 + 2.0*h21 + h22) - (h00 + 2.0*h01 + h02)) * 0.2;
  float hy = ((h02 + 2.0*h12 + h22) - (h00 + 2.0*h10 + h20)) * 0.2;
  // micro-relief de la matière (pierre : grain ; acier, argent : brossé horizontal)
  vec2 mg;
  // Tour 7 : le brossé court d'un bord à l'autre (0,04 le long du trait au lieu de 0,3) ; les tirets
  // de 3 unités se rangeaient au pas de la grille du bruit et tissaient une toile sous l'arche.
  if (uAniso > 0.5) { float a0 = vn(vec2(p.x*0.04, p.y*2.4*kf)); float a1 = vn(vec2(p.x*0.04, p.y*2.4*kf + 0.5)); mg = vec2(0.0, (a1 - a0) * 0.6); }
  else { vec2 q = p*2.2; float b0 = vn(q); mg = vec2(vn(q + vec2(0.4,0.0)) - b0, vn(q + vec2(0.0,0.4)) - b0) * 0.7; }
  mg *= uMat.w;
  float inkG = uInk * smoothstep(0.08, 0.26, d);
  bool inB = p.x > uSplit.x && p.x < uSplit.z && p.y > uSplit.y && p.y < uSplit.w;
  bool gild = uMetal > 0.5 && !inB;
  vec3 N = normalize(vec3(-hx*uDepth*0.5 - mg.x, -hy*uDepth*0.5 - mg.y, 1.0));
  vec3 N0 = normalize(vec3(-mg, 1.0));
  // l'encre comble la taille (surface presque plane) ; la dorure, elle, épouse le V
  N = normalize(mix(N, N0, inkG * (gild ? 0.25 : 0.85)));
  float cs = cos(uTurn), sn = sin(uTurn);
  vec3 Nw = rotY(N, cs, sn);
  vec3 P = vec3(uv.x, uv.y*1.4, 0.0);
  vec3 L = normalize(uLampP - P);
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  // Tour 10 : le reflet de la lampe n'est plus un bandeau droit (lu « vitre ») : c'est le reflet
  // anisotrope d'une petite source sur un cuivre brossé. Un point chaud juste sous la lampe, que les
  // rayures du polissage étirent en une colonne de filés perpendiculaire au brossé, qui s'éteint en
  // s'éloignant. Le balancement (uTurn) et la lampe (uLampP.x) la déplacent ; la forme reste.
  vec2 gq = P.xy - vec2(uLampP.x + uTurn*2.6, uLampP.y + 0.05);
  // Tour 11 : le reflet était une pile de filés séparés (gStk seuillé, queue allumée seulement sur
  // les rayures). Un spéculaire anisotrope est une traînée continue qui s'évase et s'éteint en
  // s'éloignant ; les rayures ne font que la moduler. Base continue + modulation douce.
  float gStk = smoothstep(0.2, 0.95, vn(vec2(p.x*0.02 + p.y*0.003, (p.y*2.4 - p.x*0.36)*kf) + 4.0));
  // Tour 12 : la traînée suit exactement la perpendiculaire du brossé (pente 0,15 des rayures),
  // s'allonge (cœur 0,012, queue 0,7) et s'évase moins ; le cœur est moins modulé (plus de masses).
  gq.x += 0.15 * gq.y;
  float gCore = exp(-(gq.x*gq.x/0.0009 + gq.y*gq.y/0.012));
  float gSp = 1.0 + abs(gq.y) * 2.2;
  float gTail = exp(-gq.x*gq.x/(0.0024*gSp)) * exp(-abs(gq.y)/0.7) * inversesqrt(gSp);
  float glint = gCore * (0.8 + 0.2*gStk) + gTail * (0.5 + 0.5*gStk);
  float amb = 0.44, kd = uMat.x, ks = uMat.y, sh = uMat.z;
  float dl = max(dot(Nw, L), 0.0), dl0 = max(dot(N0, L), 0.0);
  float ao = 1.0 - (uChipMode > 0.5 ? 0.5 : 0.68) * smoothstep(0.06, 0.8, d);
  // Tour 12 : dans le cartouche de pierre, le lettrage fin se lit par son ombre : creux plus sombre.
  if (inB && uChipMode < 0.5) ao = min(ao, 1.0 - 0.8 * smoothstep(0.05, 0.42, d));
  float sp = ks * pow(max(dot(Nw, H), 0.0), sh);
  // lumière rasante : un projecteur bas qui traverse la plaque une fois
  vec3 Lr = normalize(vec3(uRake.x, 0.6, 0.2) - P);
  float rk = uRake.y * (max(max(dot(Nw, Lr), 0.0) - max(dot(N0, Lr), 0.0), 0.0) * 1.1 + 0.6 * pow(max(dot(Nw, normalize(Lr + V)), 0.0), sh * 0.6 + 6.0));
  // encre : film sur toute la plaque, puis essuyée par un front ; elle reste au fond des tailles
  float wc = (uv.x*0.5 + uv.y) / 1.5;
  float film = uFilm * smoothstep(uWipe*1.35 - 0.2, uWipe*1.35, wc);
  float ia = max(inkG * 0.95, film * (inB ? 0.22 : 0.6));
  vec3 inkC = inB ? cInkB : cInkA;
  vec3 inkLit;
  if (gild) inkLit = inkC * (0.28 + 0.8*dl) * ao + cLamp * (0.75*pow(max(dot(Nw,H),0.0), 40.0) + rk*1.2);
  else inkLit = inkC * (0.85 + 0.2*dl) + cLamp * 0.15 * pow(max(dot(Nw,H),0.0), 30.0);
  // mode recouvrement (la matière du dos est le vrai dos, en dessous) : ombres et lumières relatives
  float s = (amb + kd*dl) / (amb + kd*dl0) * ao;
  float dk = min(s, 1.0);
  // taille fraîche : le burin découvre une matière plus claire (pierre vive, métal à nu, or sous la laque)
  // Tour 11 : dans le cartouche de pierre, la taille fraîche (plus claire) effaçait le lettrage sur
  // l'ivoire ; elle s'y éclaircit moins, et le creux garde son ombre : le texte se lit avant l'encre.
  float fr = smoothstep(0.06, 0.24, d) * (uChipMode > 0.5 ? 0.85 : (inB ? 0.16 : 0.42));
  vec3 frLit = cFresh * (0.45 + 0.8*dl) * ao + cLamp * 0.55 * pow(max(dot(Nw, H), 0.0), 24.0) + cLamp * rk * 0.9;
  // Tour 12 : sur la laque (LR), l'or découvert du lettrage du cartouche brille avant l'encrage
  // (les parois du V d'un trait fin regardaient l'ombre : un or brun, sombre sur la laque).
  if (inB && uMetal > 0.5) frLit = cFresh * (0.85 + 0.5*dl) + cLamp * 0.35 * pow(max(dot(N0, H), 0.0), 12.0);
  vec3 c = frLit * fr * (1.0 - ia) + inkLit * ia; float a = fr * (1.0 - ia) + ia;
  c *= mix(dk, 1.0, a*0.8); a = 1.0 - (1.0 - a) * dk;
  c += (cAlb * max(s - 1.0, 0.0) * 0.9 + cSpec * cLamp * sp + cLamp * rk * 0.8) * (1.0 - ia*0.75);
  {
    // Tour 6 : le reflet large de la lampe glisse aussi sur la matière découverte (balancement visible)
    // Tour 10 : même image de la lampe que sur le vernis (traînée continue, Tour 11), plus de bandeau
    float gl2 = glint * 0.6 + 0.12 * gTail;
    c += cSpec * cLamp * gl2 * clamp(ks * 0.55, 0.03, 0.22) * (1.0 - ia*0.6) * (1.0 - fr*0.5);
  }
  // mode vernis (composing) : plaque neutre, l'épure découvre le métal clair
  // Le sillon se lit par ses deux flancs : l'un prend la lampe, l'autre tombe dans l'ombre ; la
  // lèvre du vernis porte une ombre fine de part et d'autre. Le vernis garde la flaque de la lampe.
  float scr = smoothstep(0.025, 0.12, d);
  float vm = vn(p*0.09) * 0.6 + vn(p*0.31) * 0.4;
  vec2 lq = (P.xy - uLampP.xy) * vec2(1.0, 0.8);
  float pool = exp(-dot(lq, lq) * 2.4);
  float lip = smoothstep(0.0, 0.025, d) * (1.0 - scr);
  // barbes du vernis : le bourrelet soulevé de part et d'autre du sillon prend la lampe sur sa face
  // tournée vers elle, et pose une ombre courte sur l'autre : le V se lit même en vignette.
  float brr = t0.g * (1.0 - scr);
  float fl = clamp(dot(Nw.xy, normalize(0.5*L.xy + vec2(-0.55, -0.75))) * 3.2, -1.0, 1.0);
  // vernis posé au tampon : marbrure du tampon, voile cireux qui accroche la lampe, et les fines
  // rayures du polissage du cuivre qui transparaissent sous la cire.
  // Tour 6 : plus de grain fin isotrope (il se lisait « cuir repoussé ») ; la micro-normale suit le
  // polissage du cuivre, en stries longues, et le reflet devient un filé de métal, pas un pore.
  float mot = vn(p*0.6)*0.65 + vn(p*2.0 + 7.0)*0.35;
  vec2 wq = vec2(p.x*0.035 + p.y*0.006, (p.y*2.6 - p.x*0.39)*kf); float w0 = vn(wq);
  vec3 Ng = normalize(vec3((vn(wq + vec2(0.35,0.0)) - w0)*0.25, (vn(wq + vec2(0.0,0.35)) - w0)*0.9, 1.0));
  // Tour 12 : loin de la lampe, les rayures restent discrètes (un brossé ne se lit que dans la
  // lumière) ; partout à égale force, elles veinaient le cuivre comme un bois.
  float sheen = pow(max(dot(Ng, H), 0.0), 40.0) * (0.12 + pool);
  // le miroir du cuivre sous la cire : le reflet anisotrope de la lampe (glint, Tour 10), teinté
  // cuivre (un métal colore son reflet), allume aussi les rayures du polissage autour de lui.
  float gleam = 0.5 * glint;
  // patine inégale : là où le vernis est plus mince, le cuivre rosit au travers ; ailleurs il fonce
  float thin = smoothstep(0.42, 0.85, vn(p*0.045 + 5.0)) * 0.7 + smoothstep(0.5, 0.9, vn(p*0.13 + 2.0)) * 0.3;
  // Tour 7 : une seule direction de polissage (pente 0,15, celle de la micro-normale) ; la seconde
  // octave croisait la première à angle droit et tissait un quadrillage de toile sous l'arche.
  // Le long de la strie, le bruit varie à peine (0,02) : plus de tirets coupés au pas de la grille
  // du bruit, qui se rangeaient en damier ; une rayure de polissage court d'un bord à l'autre.
  float hair = (smoothstep(0.8, 0.97, vn(vec2(p.x*0.02 + p.y*0.003, (p.y*2.4 - p.x*0.36)*kf))) * 0.6
             + smoothstep(0.84, 0.98, vn(vec2(p.x*0.03 + p.y*0.005, (p.y*1.5 - p.x*0.225)*kf) + 11.0)) * 0.4)
             * (0.55 + 0.45 * vn(p*0.05 + 3.0));
  // Tour 7 : le vernis ne prend plus le grain de la matière de la rareté (mg, pierre en SR) : ce grain
  // fin, croisé avec les stries, se lisait en tirets rangés, une toile. Normale du seul relief.
  float dlv = max(dot(rotY(normalize(vec3(-hx*uDepth*0.5, -hy*uDepth*0.5, 1.0)), cs, sn), L), 0.0);
  // Tour 9 : la marbrure (vm, mot) et la patine (thin) faisaient des taches nuageuses sans bords,
  // lues « fumée ». Elles tombent à un murmure ; la vie de la plaque passe par le reflet, qui a une forme.
  vec3 gcol = cGround * (0.46 + 0.3*dlv + 0.025*vm + 0.04*mot + 0.42*pool) * (1.0 - 0.55*lip) + cLamp * (0.2 * pool * pow(max(H.z,0.0), 6.0))
            + cLamp * 0.09 * sheen + cCopper * 0.06 * hair * (0.12 + pool + gleam);
  // Tour 7 : la patine, les rayures et le reflet prennent la teinte du cuivre rouge (jeton
  // --color-reveal-copper), plus celle du métal clair sous la pointe, qui tirait la plaque vers le laiton.
  gcol = mix(gcol * 0.97, gcol + cCopper * (0.01 + 0.03*pool), thin);
  // Tour 11 : le reflet de la lampe est une traînée anisotrope continue (cœur sous la lampe, queue
  // qui s'évase et s'éteint), que les rayures du brossé modulent sans la découper en filés.
  gcol += ((cCopper * 0.13 + cLamp * 0.06) * glint * 1.3 + cLamp * 0.2 * gCore * (0.65 + 0.35*gStk) + cLamp * 0.05 * gTail) * (1.0 - 0.6*lip);
  // Tour 9 : le sillon tient l'encre. Les flancs du V sont du cuivre nu qui prend la lampe ; le fond
  // de la taille est comblé d'encre noire chaude, nette, avec un fil de lumière humide. La normale
  // est celle du seul relief (sans le grain de la rareté, qui rendait le sillon granuleux).
  vec3 Nr = rotY(normalize(vec3(-hx*uDepth*0.5, -hy*uDepth*0.5, 1.0)), cs, sn);
  float flr = clamp(dot(Nr.xy, normalize(0.5*L.xy + vec2(-0.55, -0.75))) * 3.2, -1.0, 1.0);
  vec3 mlFlank = mix(cScribe, cCopper, 0.6) * (0.42 + 0.7*flr) * (0.6 + 0.4*dlv) + cLamp * 0.3 * max(flr, 0.0) * pow(max(dot(Nr,H),0.0), 10.0);
  float core = smoothstep(0.3, 0.62, d);
  vec3 inkW = cGround * 0.14 + cLamp * 0.06 * pow(max(dot(N0, H), 0.0), 60.0);
  vec3 ml = mix(mlFlank, inkW, core) + cLamp * rk;
  ml = max(ml, cGround * 0.12);
  vec3 cg = mix(gcol, ml, scr);
  // biseau de la plaque, limé et bruni : un filet de cuivre nu qui prend la lampe tout autour
  float bz = 1.0 - smoothstep(0.0, 1.7, -sdR(p));
  cg = mix(cg, mix(cScribe, cCopper, 0.55) * (0.28 + 0.7*dlv) + cLamp * 0.3 * pow(max(dot(Nw,H),0.0), 18.0), bz * 0.75);
  // poncif : la poudre posée sur le vernis ; là où la pointe a tracé, le sillon l'a emportée
  if (uPon > 0.0) {
    float pz = texture2D(uPonT, uv).r * uPon * (1.0 - smoothstep(0.004, 0.05, d)) * (1.0 - bz);
    cg = mix(cg, min(cScribe * (0.95 + 0.5*pool), vec3(1.0)), pz * 0.5);
  }
  cg = cg * (1.0 - 0.5 * brr * max(-fl, 0.0)) + (cScribe * 0.34 + cLamp * 0.12 * pool) * brr * max(fl, 0.0);
  // Dissolvant du vernis.
  // Tours 12 à 17 : une lisière (bord liquide, capillarité, îlots, film qui s'amincit) qui traversait
  // la plaque ; quatre tours d'affinage ne l'ont pas empêchée de se lire comme une bande qui balaie.
  // Tour 18 : plus de front du tout. Le vernis devient transparent partout à la fois, en ~400 ms :
  // l'épure du dos monte d'abord dans le vernis (le décalque, voir samp), la matière ensuite.
  // Une plage lente (±0,07 sur une rampe de 1,0) décale à peine le fondu d'un endroit à l'autre :
  // assez pour lire une matière qui s'imbibe, trop peu pour former un bord.
  float m = smoothstep(0.0, 1.0, uMatter + (vn(p*0.04 + 1.7) - 0.5)*0.14);
  float mm = m*m*(3.0 - 2.0*m);
  // en devenant transparent, le vernis s'éclaircit vers l'ambre, sans dépasser la clarté de la
  // matière dessous (pâle sur la pierre, sourd sur la laque)
  vec3 lw = vec3(0.3, 0.59, 0.11);
  float akl = clamp(dot(cAlb, lw) / max(dot(cCopper, lw), 0.001), 0.3, 1.0);
  cg = mix(cg, (cCopper * 0.95 + cLamp * 0.05) * akl, 0.3 * smoothstep(0.0, 0.5, m) * (1.0 - m));
  c = mix(cg, c, mm); a = mix(1.0, a, mm);
  // pointe de l'outil : un point de lumière chaud et discret
  vec2 du = p - uTool.xy; float r2 = dot(du, du);
  c += cLamp * uTool.z * (0.75*exp(-r2/0.5) + 0.1*exp(-r2/9.0));
  // copeaux (métaux) ou poussière (pierre), derrière l'outil
  float ca = 0.0; vec3 cc = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec4 ch = uChip[i];
    if (ch.w < 0.0 || ch.w > 1.0) continue;
    vec2 q = p - ch.xy; float co = cos(ch.z), si = sin(ch.z);
    q = vec2(co*q.x + si*q.y, -si*q.x + co*q.y);
    float fade = 1.0 - smoothstep(0.55, 1.0, ch.w);
    float gr = smoothstep(0.0, 0.4, ch.w);
    if (uChipMode > 0.5) {
      vec2 ce = vec2(-0.7 - 1.1*ch.w, -0.55 - 0.35*ch.w);
      vec2 r = q - ce; float rr = length(r);
      float th = atan(r.y, r.x) + ch.w*5.0;
      float R = 0.3 + 0.65*gr; float best = 9.0;
      for (int k = 0; k < 2; k++) {
        float ph = mod(th, 6.2832) + 6.2832*float(k);
        if (ph < 12.566*gr) best = min(best, abs(rr - R*(1.0 - ph/12.566)));
      }
      float w = 0.12 + 0.08*gr;
      float rib = (1.0 - smoothstep(w*0.5, w, best)) * fade;
      if (rib > 0.0) {
        vec3 nc = normalize(vec3(normalize(r + 1e-4)*0.7, 0.7));
        vec3 col = cChip * (0.45 + 0.6*max(dot(nc, L), 0.0)) + cLamp * 0.9 * pow(max(dot(nc, H), 0.0), 26.0);
        cc = mix(cc, col, rib); ca = max(ca, rib * 0.9);
      }
    } else {
      for (int k = 0; k < 3; k++) {
        vec2 o = vec2(-0.6 - 1.4*ch.w*(1.0 + float(k)*0.4), (float(k) - 1.0) * (0.5 + 0.8*ch.w));
        float dd = length(q - o);
        float dot0 = (1.0 - smoothstep(0.1, 0.22, dd)) * fade;
        cc = mix(cc, cChip * (0.8 + 0.3*dl), dot0); ca = max(ca, dot0 * 0.8);
      }
    }
  }
  c = mix(c, cc, ca); a = mix(a, 1.0, ca);
  // sortie prémultipliée « sûre » : la lumière ajoutée devient une couche claire couvrante
  a = max(a, max(c.r, max(c.g, c.b)));
  gl_FragColor = vec4(c, a) * mask;
}`;

export function initGL(canvas: HTMLCanvasElement): GLState | null {
  let gl: WebGLRenderingContext | null = null;
  try {
    // Contrôle du repli (`?gvnogl=1`), en dev seulement : jamais un interrupteur en production.
    if (process.env.NODE_ENV !== 'production' && /[?&]gvnogl=1/.test(location.search)) return null;
    gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false });
  } catch (e) {
    console.warn('[engraving] WebGL indisponible', e);
    gl = null;
  }
  if (!gl) return null;
  const g = gl;
  const sh = (type: number, src: string): WebGLShader | null => {
    const s = g.createShader(type);
    if (!s) return null;
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) {
      console.warn('[engraving] shader', g.getShaderInfoLog(s));
      return null;
    }
    return s;
  };
  const vs = sh(g.VERTEX_SHADER, VS);
  const fs = sh(g.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return null;
  const pr = g.createProgram();
  if (!pr) return null;
  g.attachShader(pr, vs);
  g.attachShader(pr, fs);
  g.linkProgram(pr);
  if (!g.getProgramParameter(pr, g.LINK_STATUS)) {
    console.warn('[engraving] link', g.getProgramInfoLog(pr));
    return null;
  }
  g.useProgram(pr);
  const buf = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, buf);
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), g.STATIC_DRAW);
  const loc = g.getAttribLocation(pr, 'aPos');
  g.enableVertexAttribArray(loc);
  g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
  g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const tex = (unit: number): WebGLTexture | null => {
    const t = g.createTexture();
    g.activeTexture(g.TEXTURE0 + unit);
    g.bindTexture(g.TEXTURE_2D, t);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    return t;
  };
  const tHM = tex(0);
  const tFull = tex(1);
  const tPon = tex(2);
  const U: Record<string, WebGLUniformLocation | null> = {};
  const n = Number(g.getProgramParameter(pr, g.ACTIVE_UNIFORMS)) || 0;
  for (let i = 0; i < n; i++) {
    const info = g.getActiveUniform(pr, i);
    if (!info) continue;
    const name = info.name.replace(/\[0\]$/, '');
    U[name] = g.getUniformLocation(pr, info.name);
  }
  const G: GLState = { gl: g, U, tHM, tFull, tPon };
  g.uniform1i(uloc(G, 'uHM'), 0);
  g.uniform1i(uloc(G, 'uFull'), 1);
  g.uniform1i(uloc(G, 'uPonT'), 2);
  return G;
}

// Uniforme absente (éliminée par le compilateur) : null, que WebGL ignore.
function uloc(G: GLState, name: string): WebGLUniformLocation | null {
  return G.U[name] ?? null;
}

export function upload(G: GLState, unit: number, canvas: HTMLCanvasElement): void {
  const { gl } = G;
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, unit === 2 ? G.tPon : unit ? G.tFull : G.tHM);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
}

export function setStatic(G: GLState, Wd: number, Hd: number, C: BaseColors, mat: PlateMaterial | null): void {
  const { gl } = G;
  const U = (name: string): WebGLUniformLocation | null => uloc(G, name);
  gl.uniform2f(U('uTexel'), 1 / Wd, 1 / Hd);
  gl.uniform1f(U('uK'), Wd / 100);
  gl.uniform3fv(U('cGround'), C.ground);
  gl.uniform3fv(U('cScribe'), C.scribe);
  gl.uniform3fv(U('cCopper'), C.copper);
  gl.uniform3fv(U('cLamp'), C.lamp);
  if (mat) {
    const M = mat.m;
    const MC = mat.col;
    gl.uniform4f(U('uMat'), M.kd, M.ks, M.shin, M.micro);
    gl.uniform1f(U('uAniso'), M.aniso);
    gl.uniform1f(U('uDepth'), M.depth);
    gl.uniform1f(U('uMetal'), M.metal);
    gl.uniform1f(U('uChipMode'), M.chip);
    gl.uniform3fv(U('cAlb'), MC.alb);
    gl.uniform3fv(U('cSpec'), MC.spec);
    gl.uniform3fv(U('cInkA'), MC.inkA);
    gl.uniform3fv(U('cInkB'), MC.inkB);
    gl.uniform3fv(U('cChip'), MC.chip);
    gl.uniform3fv(U('cFresh'), MC.fresh);
    gl.uniform4fv(U('uSplit'), mat.split);
  } else {
    // vernis neutre (composing) : le métal de l'épure se comporte comme un métal clair
    gl.uniform4f(U('uMat'), 0.5, 0.2, 30, 0.15);
    gl.uniform1f(U('uAniso'), 0);
    gl.uniform1f(U('uDepth'), 2.2);
    gl.uniform1f(U('uMetal'), 0);
    gl.uniform1f(U('uChipMode'), 1);
    gl.uniform3fv(U('cAlb'), C.scribe);
    gl.uniform3fv(U('cSpec'), C.scribe);
    gl.uniform3fv(U('cInkA'), C.ground);
    gl.uniform3fv(U('cInkB'), C.ground);
    gl.uniform3fv(U('cChip'), C.scribe);
    gl.uniform3fv(U('cFresh'), C.scribe);
    gl.uniform4f(U('uSplit'), 0, 0, 0, 0);
  }
}

const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));

export function render(G: GLState, Wd: number, Hd: number, u: Uniforms, tool: Tool, chips: Chip[], now: number): void {
  const { gl } = G;
  const U = (name: string): WebGLUniformLocation | null => uloc(G, name);
  gl.viewport(0, 0, Wd, Hd);
  gl.uniform1f(U('uMix'), u.mix);
  gl.uniform1f(U('uGhost'), u.ghost || 0);
  gl.uniform1f(U('uPon'), u.pon || 0);
  gl.uniform1f(U('uMatter'), u.matter);
  gl.uniform1f(U('uEp'), u.ep);
  gl.uniform1f(U('uFilm'), u.film);
  gl.uniform1f(U('uInk'), u.ink);
  gl.uniform1f(U('uWipe'), u.wipe);
  gl.uniform1f(U('uTurn'), u.turn);
  gl.uniform3f(U('uLampP'), u.lx, u.ly, u.lz);
  const rt = clamp(u.rake);
  gl.uniform2f(U('uRake'), -0.35 + 1.7 * rt, Math.sin(Math.PI * rt) * u.rakeI);
  gl.uniform3f(U('uTool'), tool.x, tool.y, tool.i);
  const ch = new Float32Array(24).fill(-1);
  chips.forEach((c, i) => {
    const age = (now - c.t0) / c.life;
    ch.set([c.x, c.y, c.a, age], i * 4);
  });
  gl.uniform4fv(U('uChip'), ch);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}
