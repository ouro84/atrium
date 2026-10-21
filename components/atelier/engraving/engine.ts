// components/atelier/engraving/engine.ts
// Moteur du reveal « l'Atelier du graveur » (issue #194, PR b). Le cabinet des feuilles : pendant
// composing, une pointe sèche trace l'épure du dos de carte dans le vernis (rareté inconnue :
// plaque neutre). Dès que la carte est connue, le vernis se dissout sur la matière de la rareté et
// le burin creuse le vrai dos : sillons en V, barbes, copeaux, puis encrage, essuyage et une
// lumière rasante. Au dévoilement, la plaque gravée se retourne : c'est la carte.
//
// Port fidèle du prototype (`artist/reveal.js`) : mêmes valeurs, mêmes durées. React rend le DOM
// de la scène et passe ses refs ; le moteur n'anime que `transform` et `opacity` (Web Animations
// API), pose l'état sur la racine par attributs `data-*` (jamais de classes : CSS Modules hachés)
// et crée lui-même le canvas de la plaque dans `refs.back`. Replis : WebGL absent ou mouvement
// réduit → image fixe calculée en canvas 2D (`cpuRender`) ; canvas 2D absent (jsdom) → aucune
// plaque dessinée ; `Element.animate` absent → les animations finissent aussitôt.

import { LOGO_PATH } from '@/components/ui/logo-path';
import { ARCH, EP, logoMap, poly, samplePath, type Polyline, type Pt, type Rect } from '@/lib/engraving/geometry';
import { MAT, PLAN, type EngravingRarity } from '@/lib/engraving/timeline';
import { cpuRender, poncifCanvas } from './cpu-render';
import {
  EASE_FN,
  callJob,
  cutPieces,
  drawPiece,
  hatch,
  makeMap,
  planish,
  runQueue,
  runTweens,
  textPieces,
  track,
  tween,
  waitJob,
  type CallJob,
  type CutOpts,
  type CutPiece,
  type HeightMap,
  type Piece,
  type TextLine,
  type Workshop,
} from './heightmap';
import { initGL, render, setStatic, upload, type BaseColors, type GLState, type PlateMaterial, type RGB } from './shader';

export interface EngravingRefs {
  root: HTMLElement;
  feston: HTMLElement;
  festonIn: HTMLElement;
  shadow: HTMLElement;
  slot: HTMLElement;
  crop: HTMLElement;
  flip: HTMLElement;
  back: HTMLElement;
  backDom: HTMLElement;
  front: HTMLElement;
  iGuide: HTMLElement;
  iRule: HTMLElement;
  seal: HTMLElement;
  iText: HTMLElement;
  date: HTMLElement;
  sweep: HTMLElement | null;
  shade: HTMLElement;
}

export interface EngravingInfo {
  rarity: EngravingRarity;
  typeLabel: string;
  name: string;
}

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_IO = 'cubic-bezier(0.65, 0, 0.35, 1)';
const TURN = 'cubic-bezier(0.55, 0, 0.25, 1)';

const done = (a: Animation): Promise<boolean> => a.finished.then(
  () => true,
  () => false,
);
const rectPts = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
  [x0, y0],
];
const line = (x0: number, y0: number, x1: number, y1: number): Polyline => poly([
  [x0, y0],
  [x1, y1],
]);

// Un groupe du plan de gravure : des pièces tracées d'une traite, ou une action (`call`).
type PlanGroup = Piece[] | CallJob[];
const isCallGroup = (g: PlanGroup): g is CallJob[] => g.length > 0 && g[0].kind === 'call';
const isCutGroup = (g: PlanGroup): g is CutPiece[] => g.length > 0 && g[0].kind === 'cut';

interface EpureItem {
  at: number;
  pcs: CutPiece[];
}

// Le vrai dos mesuré, en repère carte (100 × 140).
interface BackGeometry {
  logo: Rect;
  cart: Rect;
  word?: TextLine;
  label?: TextLine;
  lore?: TextLine[];
}

type Phase = 'idle' | 'composing' | 'painting' | 'unveiling';

// L'état `S` du prototype (le travail cadencé en hérite).
interface PlateState extends Workshop {
  t0: number;
  last: number;
  raf: number;
  loop: boolean;
  odd: boolean;
  anims: Animation[];
  unveilAnims: Animation[];
  timers: ReturnType<typeof setTimeout>[];
  G: GLState | null;
  canvas: HTMLCanvasElement | null;
  soft: boolean;
  static: boolean;
  Wd: number;
  Hd: number;
  col: BaseColors;
  mat: PlateMaterial | null;
  logoD: string;
  fullMap: HeightMap | null;
  imgEp: HTMLCanvasElement | null;
  imgFull: HTMLCanvasElement | null;
  info: EngravingInfo | null;
  phase: Phase;
  started: boolean;
  isFinal: boolean;
  skipped: boolean;
  iTextAnim: Animation | null;
  flipEl: HTMLElement | null;
  flipAnim: Animation | null;
  gpuHidden: boolean;
  tilt: number;
  ampK: number;
  doneAt: number;
  done: boolean;
}

const BLACK: RGB = [0, 0, 0];

// Un canvas réduit à 0 × 0 rend son tampon tout de suite, sans attendre le ramasse-miettes.
const freeCanvas = (c: HTMLCanvasElement): void => {
  c.width = 0;
  c.height = 0;
};
const ROOT_ATTRS = ['step', 'rar', 'static', 'reduced', 'turning'] as const;

export class EngravingEngine {
  private readonly refs: EngravingRefs;
  private readonly reduced: boolean;
  // Entrée continue (l'établi a déjà posé crop, ombre, feston et réglure) : aucun fondu d'entrée.
  private readonly continuous: boolean;
  private readonly S: PlateState;
  private readonly probe: HTMLElement;
  private readonly px1: CanvasRenderingContext2D | null;
  private readonly hit: CanvasRenderingContext2D | null;
  private dead = false;

  constructor(refs: EngravingRefs, opts: { reduced: boolean; continuous?: boolean }) {
    this.refs = refs;
    this.reduced = opts.reduced;
    this.continuous = opts.continuous ?? false;
    const now = performance.now();
    this.S = {
      now,
      t0: now,
      speed: 1,
      map: null,
      tool: { x: 50, y: 146, i: 0, target: 0 },
      chips: [],
      chipRun: 0,
      dirty: false,
      queue: [],
      job: null,
      tw: [],
      u: { mix: 0, ghost: 0, pon: 0, matter: -0.2, ep: 1, film: 0, ink: 0, wipe: 0, turn: 0, lx: 0.5, ly: 0.22, lz: 1.25, rake: 0, rakeI: 0 },
      last: 0,
      raf: 0,
      loop: false,
      odd: false,
      anims: [],
      unveilAnims: [],
      timers: [],
      G: null,
      canvas: null,
      soft: false,
      static: false,
      Wd: 0,
      Hd: 0,
      col: { ground: BLACK, scribe: BLACK, copper: BLACK, lamp: BLACK },
      mat: null,
      logoD: LOGO_PATH,
      fullMap: null,
      imgEp: null,
      imgFull: null,
      info: null,
      phase: 'idle',
      started: false,
      isFinal: false,
      skipped: false,
      iTextAnim: null,
      flipEl: null,
      flipAnim: null,
      gpuHidden: false,
      tilt: 0,
      ampK: 0,
      doneAt: 0,
      done: false,
    };
    const S = this.S;
    const { root, back, slot } = refs;
    if (this.reduced) root.dataset.reduced = 'true';
    // Outils : sonde de couleur, canvas 1 × 1, contexte de mesure du lettrage.
    const probe = document.createElement('i');
    probe.setAttribute('aria-hidden', 'true');
    Object.assign(probe.style, { position: 'absolute', width: '0', height: '0', overflow: 'hidden', visibility: 'hidden', pointerEvents: 'none' });
    root.append(probe);
    this.probe = probe;
    const c1 = document.createElement('canvas');
    c1.width = c1.height = 1;
    this.px1 = c1.getContext('2d', { willReadFrequently: true });
    const hitC = document.createElement('canvas');
    hitC.width = hitC.height = 4;
    this.hit = this.px1 ? hitC.getContext('2d') : null;
    // La plaque : le canvas est posé au-dessus du vrai dos (le CSS le vise par `data-plate`).
    const canvas = document.createElement('canvas');
    canvas.dataset.plate = 'gl';
    canvas.setAttribute('aria-hidden', 'true');
    back.append(canvas);
    S.canvas = canvas;

    // WebGL logiciel (SwiftShader, llvmpipe : pas de GPU) : plaque rendue à 80 % et à 30 i/s au
    // plus, pour ne pas saturer le fil principal ; le GPU réel garde la pleine définition à 60 i/s.
    S.static = this.reduced || !this.px1;
    if (!S.static) {
      S.G = initGL(canvas);
      if (!S.G) S.static = true;
      else {
        const dbg = S.G.gl.getExtension('WEBGL_debug_renderer_info');
        const renderer = dbg ? String(S.G.gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'webgl';
        S.soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
      }
    }
    // Taille de la plaque à l'écran (colonne agrandie comprise) × devicePixelRatio (2 au plus).
    const r = slot.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1) * (S.soft ? 0.8 : 1);
    S.Wd = Math.max(180, Math.min(900, Math.round((r.width || 320) * dpr)));
    S.Hd = Math.round(S.Wd * 1.4);
    canvas.width = S.Wd;
    canvas.height = S.Hd;
    // Sans canvas 2D (jsdom), aucune plaque : la scène se déroule sur le vrai dos seul.
    S.map = this.px1 ? makeMap(S.Wd, S.Hd) : null;
    if (S.map) {
      S.col = {
        ground: this.readColor('--color-reveal-ground'),
        scribe: this.readColor('--color-reveal-scribe'),
        copper: this.readColor('--color-reveal-copper'),
        lamp: this.readColor('--color-reveal-lamp'),
      };
    } else if (S.G) {
      this.releaseGL();
      S.static = true;
    }
    if (S.G && S.map) {
      setStatic(S.G, S.Wd, S.Hd, S.col, S.mat);
      upload(S.G, 0, S.map.c);
      upload(S.G, 1, S.map.c);
    }
    if (S.static) {
      if (S.canvas) S.canvas.remove();
      S.canvas = null;
      root.dataset.static = 'true';
    }
  }

  // ---- Attente --------------------------------------------------------------------------------
  waiting(step: 'composing' | 'painting'): void {
    const S = this.S;
    if (this.dead || S.isFinal) return;
    if (step !== 'composing' || S.started) return;
    S.started = true;
    const R = this.refs;
    // Carte déjà connue (cardKnown appelé avant) : la scène entre, mais sans épure.
    const known = S.info !== null;
    if (!known) R.root.dataset.step = 'composing';
    const F = S.anims;
    if (this.continuous) {
      // Entrée continue : les quatre éléments d'entrée restent visibles, rien ne fond.
      R.crop.style.opacity = '1';
      R.shadow.style.opacity = '1';
      R.feston.style.opacity = '1';
      R.iGuide.style.opacity = '1';
      R.iGuide.style.transform = 'none';
    } else {
      this.animate(R.crop, [{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: 'ease-out' }, F);
      this.animate(R.shadow, [{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: 'ease-out' }, F);
      this.animate(R.feston, [{ opacity: 0 }, { opacity: 1 }], { duration: 1400, easing: 'ease-out' }, F);
      if (this.reduced) {
        R.iGuide.style.transform = 'none';
      } else {
        this.animate(R.iGuide, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 1100, delay: 500, easing: EASE_IO }, F);
      }
    }
    if (known) {
      if (!S.static) {
        this.animate(S.canvas, [{ opacity: 0 }, { opacity: 1 }], { duration: 360, easing: 'ease-out' }, F);
        this.startLoop();
      }
      return;
    }
    if (S.static) {
      // Repli : l'épure entière, d'un fondu (aucun mouvement).
      if (!S.map) return;
      const items = this.epurePlan();
      for (const it of items) for (const pc of it.pcs) drawPiece(S.map, pc, 0, pc.pl.len, false);
      S.imgEp = cpuRender(S.map, 'ground', S.Wd, S.Hd, S.col, null);
      if (S.imgEp) {
        R.back.append(S.imgEp);
        this.animate(S.imgEp, [{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: 'ease-out' }, F);
      }
      return;
    }
    const items = this.epurePlan();
    this.animate(S.canvas, [{ opacity: 0 }, { opacity: 1 }], { duration: 360, easing: 'ease-out' }, F);
    S.u.matter = -0.2;
    // Le poncif : avant la première taille, le dessin est reporté sur le vernis en pointillé de
    // poudre (papier piqué, ponce). La plaque n'est jamais vide, et la pointe suit ces points.
    // Dessiné dans le shader (texture de poudre) : la pointe l'emporte exactement là où elle passe,
    // au lieu d'un pointillé posé par-dessus le sillon (le « perlé » du tour 4).
    const pon = S.map ? poncifCanvas(S.map) : null;
    if (pon && S.G) upload(S.G, 2, pon);
    // La texture est copiée au GPU : le tampon du canvas (~10 Mo à DPR 2) est rendu aussitôt.
    if (pon) freeCanvas(pon);
    S.u.pon = 1; // présent dès la première image (le canvas apparaît en 360 ms)
    // Épure cadencée : chaque élément à son heure, et entre deux, la pointe repasse un trait
    // déjà fait (il se creuse un peu, la lumière y accroche davantage).
    const t0 = performance.now();
    const made: EpureItem[] = [];
    const queueItem = (i: number): void => {
      if (S.phase !== 'composing') return;
      const it = items[i];
      S.queue.push(track(it.pcs, () => made.push(it)));
    };
    S.phase = 'composing';
    items.forEach((it, i) => S.timers.push(setTimeout(() => queueItem(i), Math.max(0, it.at - (performance.now() - t0)))));
    let pass = 0;
    const repass = (): void => {
      if (S.phase !== 'composing') return;
      if (!S.job && !S.queue.length && made.length) {
        const it = made[(pass * 3 + 1) % made.length];
        pass++;
        const dpt = Math.min(1, 0.62 + 0.12 * pass);
        S.queue.push(track(it.pcs.map((pc) => ({ ...pc, speed: pc.speed * 1.5, o: { ...pc.o, depth: dpt } }))));
      }
      S.timers.push(setTimeout(repass, 900));
    };
    S.timers.push(setTimeout(repass, 3000));
    this.startLoop();
  }

  // ---- Carte connue ---------------------------------------------------------------------------
  // Le `CardBack` de la rareté est déjà rendu par React dans `refs.backDom`.
  cardKnown(info: EngravingInfo): void {
    const S = this.S;
    if (this.dead || S.isFinal || S.info) return;
    S.info = info;
    S.phase = 'painting';
    const R = this.refs;
    const r = info.rarity;
    R.root.dataset.rar = r;
    R.root.dataset.step = 'painting';
    const F = S.anims;
    // Le dissolvant emporte la poudre du poncif avec le vernis.
    tween(S, 'pon', 0, 900, 0, EASE_FN.io);
    // Cartel : l'inscription d'un seul fondu, la réglure passe de la craie au filet de la matière.
    this.animate(R.iGuide, [{ opacity: 1 }, { opacity: 0 }], { duration: 900, delay: 500, easing: 'ease-in-out' }, F);
    this.animate(R.iRule, [{ opacity: 0, transform: this.reduced ? 'none' : 'scaleX(0)' }, { opacity: 1, transform: 'none' }], { duration: 1000, delay: 500, easing: EASE_IO }, F);
    S.iTextAnim = this.animate(R.iText, [{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 700, easing: 'ease-out' }, F);
    if (r !== 'SR') this.animate(R.seal, [{ opacity: 0 }, { opacity: 0.38 }], { duration: 900, delay: 900, easing: 'ease-out' }, F);
    // Le lettrage se mesure dans la police du dos : on attend qu'elle soit chargée.
    const fonts = document.fonts as FontFaceSet | undefined;
    if (!fonts || fonts.status === 'loaded') {
      this.engrave(r);
      return;
    }
    fonts.ready.then(
      () => {
        if (!this.dead && !S.isFinal) this.engrave(r);
      },
      (e: unknown) => {
        console.warn('[engraving] polices', e);
        if (!this.dead && !S.isFinal) this.engrave(r);
      },
    );
  }

  // Le vrai dos de la rareté, sous la plaque gravée (ses ornements sont gravés par le burin).
  private engrave(r: EngravingRarity): void {
    const S = this.S;
    const R = this.refs;
    const F = S.anims;
    const d = { duration: 1100, easing: 'ease-in-out' };
    if (!S.map) {
      // Sans canvas 2D : pas de plaque, le vrai dos paraît d'un fondu.
      this.animate(R.backDom, [{ opacity: 0 }, { opacity: 1 }], d, F);
      return;
    }
    const g = this.measureBack(R.backDom, S.map);
    const m = MAT[r];
    S.mat = {
      m,
      split: [g.cart[0] + 2, g.cart[1] + 4, g.cart[0] + g.cart[2] - 2, g.cart[1] + g.cart[3] - 2],
      col: {
        alb: this.readColor(m.alb),
        spec: this.readColor(m.spec),
        inkA: this.readColor(m.inkA),
        inkB: this.readColor(m.inkB),
        chip: this.readColor(m.chipC),
        fresh: this.readColor(m.fresh),
      },
    };
    const plan = this.gravurePlan(r, g, S.map);
    // Carte de hauteur complète (gravure finie) : sert à finir vite au dévoilement, et au repli.
    const full = makeMap(S.Wd, S.Hd);
    if (!full) return;
    const saved = S.map;
    S.map = full;
    for (const grp of plan) {
      if (isCallGroup(grp)) {
        for (const pc of grp) {
          const keep: HeightMap | null = S.map;
          pc.fn();
          S.map = keep;
        }
        continue;
      }
      for (const pc of grp) drawPiece(full, pc, 0, pc.pl.len, false);
    }
    S.map = saved;
    S.fullMap = full;

    if (S.static) {
      S.imgFull = cpuRender(full, 'overlay', S.Wd, S.Hd, S.col, S.mat);
      if (S.imgFull) R.back.append(S.imgFull);
      this.animate(R.backDom, [{ opacity: 0 }, { opacity: 1 }], d, F);
      this.animate(S.imgFull, [{ opacity: 0 }, { opacity: 1 }], { ...d, delay: 200 }, F);
      if (S.imgEp) this.animate(S.imgEp, [{ opacity: 1 }, { opacity: 0 }], { ...d, delay: 300 }, F);
      return;
    }
    // Le vernis se dissout sur la matière (le vrai dos apparaît sous le canvas), puis le burin.
    R.backDom.style.opacity = '1';
    if (S.G) {
      setStatic(S.G, S.Wd, S.Hd, S.col, S.mat);
      upload(S.G, 1, full.c);
    }
    // Polices chargées après le début du dévoilement : la carte complète suffit (mix).
    if (S.phase !== 'painting') return;
    S.queue = [];
    if (S.job && S.job.kind === 'track') S.job = null;
    S.timers.forEach(clearTimeout);
    S.timers = [];
    // Tour 18 : fondu uniforme, sans front (rampe linéaire de 0,9 s ; la matière monte
    // visiblement entre ~0,4 et ~0,8 s, après le décalque).
    tween(S, 'matter', 1.3, 900, 120, EASE_FN.lin);
    // Tour 14 : les réglures de la légende, tracées tôt dans le vernis, partent avec lui.
    // Tour 18 : effacées quand le vernis est aux deux tiers transparent (0,62 s), jamais barrées.
    S.timers.push(
      setTimeout(() => {
        if (S.phase !== 'painting' || !S.G || !S.map) return;
        planish(S.map, new Path2D('M14.6 101.8H85.4V115H14.6Z'));
        upload(S.G, 0, S.map.c);
      }, 620),
    );
    // Tour 14 : l'épure du dos se lit plus tôt et plus nette dans la pierre découverte.
    // Tour 18 : le décalque d'abord (0 à 0,35 s, dans le vernis encore opaque), avant la teinte
    // de la matière ; samp le laisse monter dès que le dissolvant agit (uMatter > −0,2).
    tween(S, 'ghost', 0.66, 350, 0, EASE_FN.out);
    // Pendant l'attente, le graveur incline la plaque sous la lampe pour juger ses tailles : une
    // lumière basse et douce la traverse toutes les 4,6 s, en alternant le sens (jamais deux à la fois).
    let glN = 0;
    const glint = (): void => {
      if (S.phase !== 'painting') return;
      if (!S.tw.some((t) => t.key === 'rake')) {
        const fwd = glN++ % 2 === 0;
        S.u.rake = fwd ? 0 : 1;
        S.u.rakeI = S.info && S.info.rarity === 'LR' ? 0.5 : 0.36;
        tween(S, 'rake', fwd ? 1 : 0, 2300, 0, EASE_FN.io);
      }
      S.timers.push(setTimeout(glint, 4600));
    };
    S.timers.push(setTimeout(glint, 4200));
    // Attente longue après la gravure : le graveur reprend ses tailles une à une (le burin repasse,
    // creuse un peu plus, les copeaux sortent), et une passe de lumière sur deux suit la reprise.
    const groups = plan.filter(isCutGroup);
    let n = 0;
    const recut = (): void => {
      if (S.phase !== 'painting' || !groups.length) return;
      if (!S.job && !S.queue.length) {
        const grp = groups[(n * 5 + 2) % groups.length];
        S.queue.push(track(grp.map((pc) => ({ ...pc, speed: pc.speed * 1.35, o: { ...pc.o, depth: Math.min(1, (pc.o.depth || 0.6) * 1.1) } }))));
        if (n % 2 === 1) {
          S.queue.push(
            callJob(() => {
              S.u.rake = 0;
              S.u.rakeI = 0.5;
              tween(S, 'rake', 1, 1800, 0, EASE_FN.io);
            }),
          );
        }
        n++;
      }
      S.timers.push(setTimeout(recut, 1100));
    };
    S.queue.push(waitJob(500));
    for (const grp of plan) {
      if (isCallGroup(grp)) {
        S.queue.push(grp[0]);
        continue;
      }
      S.queue.push(track(grp));
      S.queue.push(waitJob(160));
    }
    // Gravure finie : encrage, essuyage, puis la lumière rasante passe une fois.
    S.queue.push(
      callJob(() => {
        tween(S, 'film', S.info && S.info.rarity === 'LR' ? 0.3 : 0.75, 1100);
        tween(S, 'ink', 1, 1100);
        tween(S, 'ep', 0, 1600);
      }),
    );
    S.queue.push(waitJob(1300));
    S.queue.push(callJob(() => tween(S, 'wipe', 1, 1600, 0, EASE_FN.io)));
    S.queue.push(waitJob(1700));
    S.queue.push(
      callJob(() => {
        S.u.rake = 0;
        S.u.rakeI = 0.8;
        tween(S, 'rake', 1, 2200, 0, EASE_FN.io);
        S.done = true;
        S.timers.push(setTimeout(recut, 2600));
      }),
    );
  }

  // ---- Dévoilement ------------------------------------------------------------------------
  // Résout à PLAN[r].end ; en mouvement réduit, vers 420 ms (fondu de 360 ms, mais les traits de
  // coupe s'effacent en 420 ms) ; jamais après un destroy().
  unveil(info: EngravingInfo): Promise<void> {
    const S = this.S;
    if (this.dead) return new Promise<void>(() => undefined);
    if (S.isFinal) return Promise.resolve();
    if (!S.info) this.cardKnown(info);
    S.info = info;
    S.phase = 'unveiling';
    S.timers.forEach(clearTimeout);
    S.timers = [];
    const A = S.unveilAnims;
    const go = (e: Element | null, frames: Keyframe[], o: KeyframeAnimationOptions): Animation | null => this.animate(e, frames, o, A);
    const P = PLAN[info.rarity];
    const R = this.refs;
    if (S.iTextAnim) S.iTextAnim.finish();
    S.anims.forEach((a) => {
      if (a.playState !== 'finished') a.finish();
    });
    // Tour 10 : le texte d'état part d'un coup dès la première image du dévoilement (React le
    // retire sur data-step) ; la date prend sa place sans chevauchement.
    R.root.dataset.step = 'unveiling';
    go(R.crop, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-in' });

    if (this.reduced) {
      R.root.dataset.turning = 'reduced';
      const dr = { duration: 360, easing: 'ease-out' };
      go(R.back, [{ opacity: 1 }, { opacity: 0 }], dr);
      go(R.front, [{ opacity: 0 }, { opacity: 1 }], dr);
      if (P.seal) go(R.seal, [{ opacity: 0.38 }, { opacity: 1 }], dr);
      go(R.date, [{ opacity: 0 }, { opacity: 1 }], dr);
      if (S.skipped) A.forEach((a) => a.finish());
      return this.settle(A);
    }

    // 1. La gravure en cours se termine (carte de hauteur complète mêlée à la plaque vivante).
    S.queue = [];
    S.job = null;
    S.tool.target = 0;
    if (!S.static) {
      S.tw = S.tw.filter((t) => t.key === 'rake');
      const [f0, fd] = P.ff;
      tween(S, 'matter', 1.3, Math.min(fd, 300), f0);
      tween(S, 'mix', 1, fd, f0, EASE_FN.io);
      tween(S, 'ink', 1, fd + 120, f0, EASE_FN.out);
      tween(S, 'ep', 0, fd, f0);
      tween(S, 'wipe', 1, fd + 120, f0);
      if (P.rake) {
        const [r0, rd] = P.rake;
        S.timers.push(
          setTimeout(() => {
            S.u.rake = 0;
            S.u.rakeI = info.rarity === 'LR' ? 1.15 : 0.85;
            tween(S, 'rake', 1, rd, 0, EASE_FN.io);
          }, r0),
        );
      }
    }
    // 2. LR, UR : la lampe monte d'un cran sur la plaque. LR : la plaque s'avance vers la lumière.
    if (info.rarity === 'UR' || info.rarity === 'LR') {
      go(R.festonIn, [{ opacity: 0.74 }, { opacity: info.rarity === 'LR' ? 1 : 0.87 }], { duration: 900, delay: 100, easing: 'ease-in-out' });
    }
    // 3. Le retournement : un seul objet, la plaque gravée est le dos de la carte.
    const [t0, td] = P.flip;
    R.root.dataset.turning = 'true';
    S.flipEl = R.flip;
    const lift = P.lift;
    S.flipAnim = go(
      R.flip,
      [
        { transform: 'rotateY(0deg) translateZ(0px) scale(1)' },
        { transform: `rotateY(90deg) translateZ(${Math.round(S.Wd * 0.03)}px) scale(${1 + lift})`, offset: 0.5 },
        { transform: 'rotateY(180deg) translateZ(0px) scale(1)' },
      ],
      { duration: td, delay: t0, easing: TURN },
    );
    go(R.shadow, [{ transform: 'none', opacity: 1 }, { transform: 'scale(0.86)', opacity: 0.55, offset: 0.5 }, { transform: 'none', opacity: 1 }], { duration: td, delay: t0, easing: TURN });
    go(R.shade, [{ opacity: 0.62 }, { opacity: 0.62, offset: 0.5 }, { opacity: 0 }], { duration: td * 0.9, delay: t0 + td * 0.1, easing: 'ease-out' });
    if (P.sweep) {
      const [s0, sd] = P.sweep;
      go(
        R.sweep,
        [{ opacity: 0, transform: 'translateX(-75%)' }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.7 }, { opacity: 0, transform: 'translateX(75%)' }],
        { duration: sd, delay: s0, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' },
      );
    }
    if (P.seal) {
      const [s0, sd] = P.seal;
      go(R.seal, [{ opacity: 0.38, transform: 'scale(1.3)' }, { opacity: 1, transform: 'scale(0.97)', offset: 0.75 }, { opacity: 1, transform: 'none' }], { duration: sd, delay: s0, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' });
    }
    const [d0, dd] = P.date;
    go(R.date, [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: dd, delay: d0, easing: 'ease-out' });
    go(R.root, [{ opacity: 1 }, { opacity: 1 }], { duration: P.end, fill: 'none' }); // horloge de fin
    if (S.skipped) A.forEach((a) => a.finish());
    return this.settle(A);
  }

  // Clic, tape ou Échap pendant le dévoilement : toutes les animations à leur fin.
  skipToEnd(): void {
    if (this.dead) return;
    const S = this.S;
    S.skipped = true;
    [...S.anims, ...S.unveilAnims].forEach((a) => a.finish());
  }

  // État final, quel que soit le chemin : boucle et contexte WebGL libérés, la carte seule, à plat.
  final(): void {
    const S = this.S;
    if (this.dead || S.isFinal) return;
    S.isFinal = true;
    this.stopWork();
    [...S.anims, ...S.unveilAnims].forEach((a) => {
      if (a.playState !== 'finished') a.finish();
    });
    const R = this.refs;
    if (S.info) R.root.dataset.rar = S.info.rarity;
    R.root.dataset.step = 'final';
    delete R.root.dataset.turning;
    this.releaseGL();
    // Les animations finies restent appliquées (fill) : on les retire, data-step="final" pose tout.
    [...S.anims, ...S.unveilAnims].forEach((a) => a.cancel());
    S.anims = [];
    S.unveilAnims = [];
    // Seul le recto reste visible (le dos est en display: none) : la mémoire de la plaque est rendue.
    this.dropPlate();
  }

  // Démontage, à tout moment : timers, rAF et animations annulés, contexte WebGL libéré, et le
  // DOM rendu tel que le moteur l'a trouvé (ses nœuds, attributs et styles retirés).
  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    const S = this.S;
    this.stopWork();
    S.tw = [];
    [...S.anims, ...S.unveilAnims].forEach((a) => a.cancel());
    S.anims = [];
    S.unveilAnims = [];
    this.releaseGL();
    this.dropPlate();
    this.probe.remove();
    const R = this.refs;
    for (const k of ROOT_ATTRS) delete R.root.dataset[k];
    R.backDom.style.removeProperty('opacity');
    R.iGuide.style.removeProperty('transform');
  }

  // ---- Interne ----------------------------------------------------------------------------
  private stopWork(): void {
    const S = this.S;
    S.loop = false;
    if (S.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(S.raf);
    S.raf = 0;
    S.timers.forEach(clearTimeout);
    S.timers = [];
    S.queue = [];
    S.job = null;
  }

  // Cartes de hauteur (vivante et complète) et images de repli : tampons rendus, nœuds retirés,
  // références lâchées. Plus rien ne les lit après final() ou destroy() (le travail est arrêté).
  private dropPlate(): void {
    const S = this.S;
    for (const c of [S.map?.c, S.fullMap?.c, S.imgEp, S.imgFull]) if (c) freeCanvas(c);
    S.imgEp?.remove();
    S.imgFull?.remove();
    S.map = null;
    S.fullMap = null;
    S.imgEp = null;
    S.imgFull = null;
    S.chips = [];
    S.tw = [];
  }

  private settle(A: Animation[]): Promise<void> {
    const all = Promise.all(A.map(done));
    return new Promise<void>((resolve) => {
      void all.then(() => {
        if (!this.dead) resolve();
      });
    });
  }

  // Sans `Element.animate` (jsdom), rien n'est animé : la fin est immédiate.
  private animate(target: Element | null, frames: Keyframe[], opts: KeyframeAnimationOptions, bucket: Animation[] = this.S.anims): Animation | null {
    if (!target || typeof target.animate !== 'function') return null;
    const a = target.animate(frames, { fill: 'both', easing: EASE, ...opts });
    bucket.push(a);
    if (this.S.skipped && bucket === this.S.unveilAnims) a.finish();
    return a;
  }

  // Couleurs : jetons CSS résolus en sRGB (sonde + canvas 1 × 1).
  private readColor(name: string): RGB {
    const x = this.px1;
    if (!x) return BLACK;
    this.probe.style.color = `var(${name})`;
    const c = getComputedStyle(this.probe).color;
    x.clearRect(0, 0, 1, 1);
    x.fillStyle = '#000';
    x.fillStyle = c;
    x.fillRect(0, 0, 1, 1);
    const d = x.getImageData(0, 0, 1, 1).data;
    return [d[0] / 255, d[1] / 255, d[2] / 255];
  }

  private releaseGL(): void {
    const S = this.S;
    if (!S.G) return;
    const ext = S.G.gl.getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
    S.G = null;
    if (S.canvas) S.canvas.remove();
    S.canvas = null;
  }

  // Boucle : seulement pendant l'attente et le dévoilement, coupée au final. La lampe dérive très
  // lentement (le relief s'anime sous la lumière) ; sans travail en cours, une image sur deux.
  private readonly frame = (now: number): void => {
    const S = this.S;
    if (this.dead || !S.loop) return;
    S.raf = requestAnimationFrame(this.frame);
    S.now = now;
    const busy = S.job || S.queue.length || S.tw.length || S.chips.length || S.flipAnim;
    S.odd = !S.odd;
    if ((!busy || S.soft) && S.odd) return;
    // temps réel écoulé depuis la dernière image traitée : le travail ne ralentit pas avec la cadence
    const dt = Math.min(250, now - (S.last || now));
    S.last = now;
    runQueue(S, dt);
    runTweens(S);
    S.chips = S.chips.filter((c) => S.now - c.t0 < c.life);
    S.tool.i += (S.tool.target - S.tool.i) * 0.18;
    const t = (now - S.t0) / 1000;
    S.u.lx = 0.5 + 0.11 * Math.sin(t * 0.53) + 0.035 * Math.sin(t * 1.37);
    S.u.ly = 0.22 + 0.025 * Math.sin(t * 0.41);
    // Attente : le graveur tient la plaque et la balance sous la lampe pour
    // juger ses tailles. Seule la lumière tourne (la plaque reste en place) ; montée en 2,5 s.
    // Dès que le vernis est dissous, pendant la gravure aussi (l'attente longue ne fige plus).
    if (S.phase === 'painting' && !S.flipEl && S.u.matter >= 1.29) {
      if (!S.doneAt) S.doneAt = now;
      const ramp = Math.min(1, (now - S.doneAt) / 2500);
      const ts = (now - S.doneAt) / 1000;
      S.ampK = (S.ampK || 0.7) + ((S.done ? 1 : 0.7) - (S.ampK || 0.7)) * 0.02;
      const amp = S.ampK;
      S.u.turn = S.tilt = ramp * amp * (0.1 * Math.sin(ts * 0.95) + 0.03 * Math.sin(ts * 2.3));
    }
    if (S.flipEl) {
      const tr = getComputedStyle(S.flipEl).transform;
      const mm = tr && tr.startsWith('matrix3d(') ? tr.slice(9, -1).split(',').map(Number) : null;
      // le balancement de l'attente s'éteint en douceur sous le retournement (pas de saut de lumière)
      S.tilt = (S.tilt || 0) * 0.9;
      S.u.turn = (mm ? Math.atan2(-mm[2], mm[0]) : 0) + S.tilt;
      if (Math.abs(S.u.turn) > Math.PI / 2 + 0.05) S.gpuHidden = true;
    }
    if (S.dirty && S.G && S.map) {
      upload(S.G, 0, S.map.c);
      S.dirty = false;
    }
    if (!S.gpuHidden && S.G) render(S.G, S.Wd, S.Hd, S.u, S.tool, S.chips, S.now);
  };

  private startLoop(): void {
    const S = this.S;
    if (!S.G || S.loop || typeof requestAnimationFrame !== 'function') return;
    S.loop = true;
    S.last = 0;
    S.raf = requestAnimationFrame(this.frame);
  }

  // ---- Plans de travail -----------------------------------------------------------------------
  // Épure (composing), à la pointe sèche dans le vernis : la mise en page commune à tous les dos.
  private epurePlan(): EpureItem[] {
    const sc: CutOpts = { w: 2.1, depth: 1.0, burr: 0.75 };
    const [cx, cy, cw, ch] = EP.cart;
    const [wx, wy, ww, wh] = EP.word;
    const logo = samplePath(this.S.logoD, logoMap(EP.logo), 0.4);
    // Tour 14 : le cadre du cartouche et ses réglures viennent juste après l'arche-guide : le bas de
    // plaque se creuse dès les premières secondes au lieu de rester en pointillé jusqu'au dissolvant.
    return [
      { at: 120, pcs: cutPieces(samplePath(ARCH.guide, null, 0.4), 'scribe', 150, sc) },
      { at: 2000, pcs: cutPieces([poly(rectPts(cx + 1, cy + 1, cx + cw - 1, cy + ch - 1))], 'scribe', 165, sc) },
      { at: 3300, pcs: cutPieces([line(16, 103.4, 84, 103.4), line(84, 108.4, 16, 108.4), line(16, 113.4, 70, 113.4)], 'scribe', 240, { ...sc, w: 1.0, depth: 0.5, burr: 0.15 }) },
      { at: 4300, pcs: cutPieces(samplePath(ARCH.bead, null, 0.4), 'scribe', 160, sc) },
      { at: 7000, pcs: cutPieces(logo, 'scribe', 120, { ...sc, w: 1.0, depth: 0.6 }) },
      { at: 9400, pcs: cutPieces([line(wx, wy, wx + ww, wy), line(wx + ww, wy + wh, wx, wy + wh)], 'scribe', 240, { ...sc, w: 1.0, depth: 0.5, burr: 0.15 }) },
    ];
  }

  // Gravure (painting), au burin dans la matière : le vrai dos de la rareté, mesuré sur le DOM.
  private gravurePlan(r: EngravingRarity, g: BackGeometry, map: HeightMap): PlanGroup[] {
    const S = this.S;
    const deep = (w: number, depth: number, b = 0.55): CutOpts => ({ w, depth, burr: b, chips: true });
    const P: PlanGroup[] = [];
    const [cx, cy, cw, ch] = g.cart;
    P.push(cutPieces([poly(rectPts(cx + 1, cy + 1, cx + cw - 1, cy + ch - 1))], 'cut', 320, deep(0.66, 0.62, 0.45)));
    P.push(cutPieces([line(cx + 1.2, cy + 2.6, cx + cw - 1.2, cy + 2.6)], 'cut', 280, { w: 0.44, depth: 0.48, burr: 0.3, chips: true, taper: true }));
    // Le lettrage du cartouche aussitôt après son cadre : le bas de plaque se remplit dès le début.
    const letters: TextLine[] = [];
    if (g.label) letters.push(g.label);
    if (g.lore) letters.push(...g.lore);
    // Tour 11 : lettrage un peu plus profond (0,38 à 0,48) : son ombre porte, il reste lisible.
    if (letters.length) P.push(textPieces(map, letters, 0.48, 72));
    // Puis le mot, sous le logo déjà tracé à l'épure : une étape lisible au milieu de l'attente.
    if (g.word) P.push(textPieces(map, [g.word], 0.6, 40));
    if (r === 'SSR') {
      P.push(cutPieces(samplePath(ARCH.jambOut, null, 0.4), 'cut', 190, { ...deep(0.62, 0.62), taper: true }));
      P.push(cutPieces(samplePath(ARCH.jambIn, null, 0.4), 'cut', 190, { ...deep(0.62, 0.62), taper: true }));
    } else {
      P.push(cutPieces(samplePath(ARCH.fillet, null, 0.4), 'cut', 240, deep(0.7, 0.6)));
    }
    P.push(cutPieces(samplePath(ARCH.bead, null, 0.4), 'cut', 240, deep(1.05, 0.72)));
    if (r === 'LR') {
      P.push([
        callJob(() => {
          if (S.map) planish(S.map, new Path2D(ARCH.key));
        }),
      ]);
      P.push(cutPieces(samplePath(ARCH.key, null, 0.25), 'cut', 100, deep(0.5, 0.6, 0.4)));
      P.push(hatch(new Path2D(ARCH.gem), { x: 0, y: 0, ox: 0, oy: 0, s: 1 }, [48.7, 5.1, 51.3, 9.1], 0.32, 0.5, 90, map.k));
      P.push(cutPieces(samplePath(ARCH.gem, null, 0.2), 'cut', 80, deep(0.32, 0.6, 0.3)));
      // La clef posée, le graveur incline la plaque vers la lampe : un premier reflet rasant, plus
      // bas que celui de la fin, éprouve les tailles avant le logo (l'attente longue ne s'endort pas).
      P.push([
        callJob(() => {
          S.u.rake = 0;
          S.u.rakeI = 0.7;
          tween(S, 'rake', 1, 2600, 0, EASE_FN.io);
        }),
      ]);
    }
    if (r === 'UR') {
      const rays: Polyline[] = [];
      for (let i = 0; i <= 28; i++) {
        const t = Math.PI + (i / 28) * Math.PI;
        const r1 = i % 2 ? 36 : 40.4;
        const r0 = 13 + (i % 2) * 3;
        const a: Pt = [50 + r0 * Math.cos(t), 50 + r0 * Math.sin(t)];
        const b: Pt = [50 + r1 * Math.cos(t), 50 + r1 * Math.sin(t)];
        rays.push(poly(i % 2 ? [b, a] : [a, b]));
      }
      P.push(cutPieces(rays, 'cut', 330, { w: 0.3, depth: 0.42, burr: 0.25, taper: true }));
    }
    const lm = logoMap(g.logo);
    const logoLines = samplePath(S.logoD, lm, 0.35);
    P.push(cutPieces(logoLines, 'cut', 170, deep(0.5, 0.62, 0.45)));
    P.push(hatch(new Path2D(S.logoD), lm, [g.logo[0], g.logo[1], g.logo[0] + g.logo[2], g.logo[1] + g.logo[3]], 0.42, 0.46, 460, map.k));
    return P;
  }

  // Lecture du vrai dos : logo, mot, cartouche, lettrage (positions en repère carte), par les
  // attributs `data-part` de `CardBack` ; le premier `label`/`lore` est celui du stade de base.
  private measureBack(back: HTMLElement, map: HeightMap): BackGeometry {
    const S = this.S;
    const plate = back.querySelector<HTMLElement>('[data-part="plate"]') ?? back;
    const B = back.getBoundingClientRect();
    const u = (v: number): number => (v / B.width) * 100;
    const R = (e: Element): Rect => {
      const r = e.getBoundingClientRect();
      return [u(r.left - B.left), u(r.top - B.top), u(r.width), u(r.height)];
    };
    const g: BackGeometry = { logo: EP.logo, cart: EP.cart };
    const lg = plate.querySelector('[data-part="logo"]');
    if (lg) g.logo = R(lg);
    const ct = plate.querySelector('[data-part="cartouche"]');
    if (ct) g.cart = R(ct);
    // Le lettrage se place par des Range (absentes de jsdom : pas de lettrage gravé).
    const x = this.hit;
    if (!x || typeof Range === 'undefined' || typeof Range.prototype.getBoundingClientRect !== 'function') return g;
    const f = S.Wd / (back.offsetWidth || 1) / (S.Wd / 100); // px CSS -> unités carte
    const textLine = (e: Element, text: string, rect: Rect): TextLine => {
      const cs = getComputedStyle(e);
      const size = parseFloat(cs.fontSize) * f;
      const ls = (parseFloat(cs.letterSpacing) || 0) * f;
      const font = `${cs.fontStyle} ${cs.fontWeight} ${(size * map.k).toFixed(2)}px ${cs.fontFamily}`;
      x.font = font;
      const mt = x.measureText('Hg');
      const asc = (mt.fontBoundingBoxAscent || size * map.k * 0.8) / map.k;
      const des = (mt.fontBoundingBoxDescent || size * map.k * 0.2) / map.k;
      const top = rect[1];
      const h = rect[3];
      const base = top + (h - (asc + des)) / 2 + asc;
      return { text, font, ls: `${(ls * map.k).toFixed(2)}px`, x: rect[0], x1: rect[0] + rect[2], base, mid: base - size * 0.32, y0: base - asc, y1: base + des };
    };
    const rangeRect = (node: Node, a: number, b: number): Rect => {
      const rg = document.createRange();
      rg.setStart(node, a);
      rg.setEnd(node, b);
      const r = rg.getBoundingClientRect();
      return [u(r.left - B.left), u(r.top - B.top), u(r.width), u(r.height)];
    };
    const textLen = (node: Node): number => (node.textContent ?? '').length;
    const wm = plate.querySelector('[data-part="wordmark"]');
    if (wm && wm.firstChild) {
      const t = (wm.textContent ?? '').trim();
      g.word = textLine(wm, t, rangeRect(wm.firstChild, 0, textLen(wm.firstChild)));
    }
    const lb = plate.querySelector('[data-part="label"]');
    if (lb && lb.firstChild) {
      const t = lb.textContent ?? '';
      g.label = textLine(lb, getComputedStyle(lb).textTransform === 'uppercase' ? t.toUpperCase() : t, rangeRect(lb.firstChild, 0, textLen(lb.firstChild)));
      g.label.speedK = 0.6;
    }
    const lo = plate.querySelector('[data-part="lore"]');
    if (lo && lo.firstChild) {
      const tn = lo.firstChild;
      const txt = tn.textContent ?? '';
      const pr = lo.getBoundingClientRect();
      const lines: { top: number; left: number; right: number; h: number; words: string[] }[] = [];
      let cut = false;
      for (const mt of txt.matchAll(/\S+/g)) {
        const at = mt.index ?? 0;
        const rr = document.createRange();
        rr.setStart(tn, at);
        rr.setEnd(tn, at + mt[0].length);
        const r = rr.getBoundingClientRect();
        if (r.top >= pr.bottom - 1) {
          cut = true;
          break;
        }
        const last = lines[lines.length - 1];
        if (last && Math.abs(last.top - r.top) < 3) {
          last.words.push(mt[0]);
          last.right = r.right;
        } else lines.push({ top: r.top, left: r.left, right: r.right, h: r.height, words: [mt[0]] });
      }
      g.lore = lines.map((L, i) => {
        const text = L.words.join(' ') + (cut && i === lines.length - 1 ? '…' : '');
        const tl = textLine(lo, text, [u(L.left - B.left), u(L.top - B.top), u(L.right - L.left), u(L.h)]);
        tl.fine = true;
        return tl;
      });
    }
    return g;
  }
}
