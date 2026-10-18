'use client';

// components/dev/CardLabClient.tsx
// Matrice statique (aucun Supabase, aucun LLM) : un type par ligne (6), une rareté par
// colonne (4) = 24 cartes, plus une rangée de « petites cartes » à 170 px (mode compact).
// Contrôles : éclairage Auto/Jour/Nuit, stade, statut, illustration (détourée / brute /
// aucune), holo (statique par défaut, démo, démo répétée, interactif), planche « Prise en
// main » (#215 : LR et UR Métal figées aux six positions de la planche validée, pour les
// contrôles WebKit, mémoire et moiré), « Montrer le dos » (remplace les rectos par les dos)
// et « Dos : pire cas » (trois stades déverrouillés, lores de trois lignes : contrôle de la
// tablette, #215). Un bouton « Plein écran » par carte ouvre CardFullscreen (holo interactif,
// verso). Sert à juger le recto (#153) et le dos (#215) dans toutes leurs combinaisons, jour et
// nuit. Pas de CardInspector ici : les cartes
// ont des id fictifs, une Server Action (toggleQuest, regenerateCardImage…) échouerait dessus.
import { useEffect, useMemo, useState } from 'react';
import { CardBack } from '@/components/card/CardBack';
import { CardBase, TYPE_LABELS } from '@/components/card/CardBase';
import { CardFullscreen } from '@/components/card/CardFullscreen';
import { HoldSweepBoard } from '@/components/dev/HoldSweepBoard';
import { Button } from '@/components/ui/Button';
import { CheckboxField, Select } from '@/components/ui/Field';
import { decorUrlFor } from '@/lib/card-decor';
import type { HoloMode } from '@/lib/holo-motion';
import { VALID_RARITIES } from '@/lib/rarity';
import type { Card, CardRarity, CardStage, CardStatus, CardType } from '@/types';

type Lighting = 'auto' | 'light' | 'dark';
export type Illustration = 'cutout' | 'raw' | 'none';

const TYPES: CardType[] = ['METAL', 'EARTH', 'PLANT', 'FIRE', 'WATER', 'LIGHTNING'];
const RARITIES: readonly CardRarity[] = VALID_RARITIES;

const LIGHTING_OPTIONS: { value: Lighting; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'light', label: 'Jour' },
  { value: 'dark', label: 'Nuit' },
];

const STAGE_OPTIONS: { value: CardStage; label: string }[] = [
  { value: 'base', label: 'Base' },
  { value: 'nv1', label: 'Nv. 1' },
  { value: 'nv2', label: 'Nv. 2' },
];

const STATUS_OPTIONS: { value: CardStatus; label: string }[] = [
  { value: 'HAND', label: 'Exposition (HAND)' },
  { value: 'DECK', label: 'Réserve (DECK)' },
  { value: 'ARCHIVED', label: 'Panthéon (ARCHIVED)' },
];

const ILLUSTRATION_OPTIONS: { value: Illustration; label: string }[] = [
  { value: 'cutout', label: 'Détourée' },
  { value: 'raw', label: 'Brute' },
  { value: 'none', label: 'Aucune' },
];

type Sweep = 'none' | '306' | '200';

const SWEEP_OPTIONS: { value: Sweep; label: string }[] = [
  { value: 'none', label: 'Aucune' },
  { value: '306', label: '306 px' },
  { value: '200', label: '200 px (aperçu de l’inspecteur)' },
];

const HOLO_OPTIONS: { value: HoloMode; label: string }[] = [
  { value: 'static', label: 'Statique' },
  { value: 'demo', label: 'Démo' },
  { value: 'demo-repeat', label: 'Démo répétée' },
  { value: 'interactive', label: 'Interactif' },
];

// Créatures détourées (une par type) et illustrations brutes (deux types seulement,
// les autres retombent sur le décor du type). Fichiers de public/dev/card-lab/.
const CUTOUT: Record<CardType, string> = {
  METAL: '/dev/card-lab/lamette.webp',
  EARTH: '/dev/card-lab/caillouc.webp',
  PLANT: '/dev/card-lab/germelin.webp',
  FIRE: '/dev/card-lab/levainou.webp',
  WATER: '/dev/card-lab/gouttelin.webp',
  LIGHTNING: '/dev/card-lab/bitronce.webp',
};

const RAW: Partial<Record<CardType, string>> = {
  EARTH: '/dev/card-lab/earth-raw.webp',
  PLANT: '/dev/card-lab/plant-raw.webp',
};

type Persona = {
  name: [string, string, string];
  origin: string;
  attacks: [[string, number], [string, number]];
  lore: [string, string, string];
};

const PERSONA: Record<CardType, Persona> = {
  METAL: {
    name: ['Coupefer', 'Coupefer Affûté', 'Coupefer Impérial'],
    origin: 'Restaurer une tondeuse ancienne',
    attacks: [['Affûtage', 20], ['Coupe nette', 50]],
    lore: [
      'Chaque lame qu’il affûte rejoint son armure.',
      'Plus sûr de lui, il reconnaît du premier coup un acier qui a vécu.',
      'Accompli, il veille sur la machine achevée avec une fierté tranquille.',
    ],
  },
  EARTH: {
    name: ['Caillouc', 'Caillouc Moussu', 'Caillouc Antique'],
    origin: 'Monter un muret en pierres sèches',
    attacks: [['Éboulis', 20], ['Lourde chute', 40]],
    lore: [
      'Il ne bouge que si le terrain l’y oblige.',
      'La mousse qui le couvre raconte chaque saison passée.',
      'Désormais pierre angulaire, il tient tout le jardin debout.',
    ],
  },
  PLANT: {
    name: ['Ronceval', 'Ronceval Fleuri', 'Ronceval Millénaire'],
    origin: 'Potager en carrés surélevés',
    attacks: [['Racine traçante', 30], ['Ondée de sève', 60]],
    lore: [
      'Il pousse là où personne ne l’attendait.',
      'Plus sûr de lui, il a déjà vu le projet prendre forme.',
      'Sa récolte nourrit tout le quartier jusqu’aux premières gelées.',
    ],
  },
  FIRE: {
    name: ['Fourneau', 'Fourneau Ardent', 'Fourneau Solaire'],
    origin: 'Entretenir le poêle à bois',
    attacks: [['Escarbille', 10], ['Bon tirage', 20]],
    lore: [
      'Il somnole près des braises et ne s’éveille qu’au parfum du bois sec.',
      'Chaque hiver le rend plus généreux en chaleur.',
      'Il réchauffe la maison entière sans jamais élever la voix.',
    ],
  },
  WATER: {
    name: ['Ruisselot', 'Ruisselot Limpide', 'Ruisselot Torrentiel'],
    origin: 'Détartrer la salle de bain',
    attacks: [['Jet d’eau', 20], ['Vague', 40]],
    lore: [
      'Il ne supporte pas le calcaire et le fait savoir.',
      'Plus aucune goutte ne lui échappe, ni aucun joint.',
      'Il coule à nouveau clair et cristallin dans toute la maison.',
    ],
  },
  LIGHTNING: {
    name: ['Kiloflux', 'Kiloflux Rapide', 'Kiloflux Cosmique'],
    origin: 'Monter un serveur domestique',
    attacks: [['Ping', 40], ['Surtension', 90]],
    lore: [
      'Il ronronne à la fréquence exacte des disques qui tournent.',
      'Il allume la pièce avant même qu’on y entre.',
      'Le réseau entier répond désormais à son moindre signal.',
    ],
  },
};

const HP: Record<CardRarity, number> = { SR: 30, SSR: 70, UR: 160, LR: 400 };

// Pire cas du dos (#215, PR c) : trois lores de plus de 140 caractères (trois lignes chacun
// sur la tablette), affichés avec les trois stades déverrouillés. Sert à contrôler sur capture
// que l'appui remonte sans qu'une ligne soit tranchée (jsdom n'a pas de mise en page).
export const BACK_STRESS_LORES = [
  'Né dans la poussière d’un atelier oublié, il garde en mémoire chaque outil posé de travers, chaque vis égarée, et attend patiemment qu’on reprenne enfin l’ouvrage.',
  'Plus sûr de lui, il trie les pièces au toucher, reconnaît l’acier fatigué au premier coup d’œil et refuse obstinément qu’on bâcle la moindre étape du chantier.',
  'Accompli, il veille sur l’ouvrage achevé avec une fierté tranquille et raconte à qui veut l’entendre les nuits de doute et les matins où tout a fini par tenir.',
] as const;

export function labCard(
  type: CardType,
  rarity: CardRarity,
  status: CardStatus,
  illustration: Illustration,
): Card {
  const p = PERSONA[type];
  const id = `lab-${type.toLowerCase()}-${rarity.toLowerCase()}`;
  // Cas limite : un nom très long sur la carte LR de type Métal.
  const longName = type === 'METAL' && rarity === 'LR' ? 'Chromarque Suprême du Garage' : p.name[0];
  const raw = RAW[type] ?? decorUrlFor({ id, type });
  return {
    id,
    status,
    type,
    rarity,
    hp: HP[rarity],
    image_prompt_base: `${type.toLowerCase()} creature`,
    name_base: longName,
    lore_base: p.lore[0],
    name_nv1: p.name[1],
    lore_nv1: p.lore[1],
    name_nv2: p.name[2],
    lore_nv2: p.lore[2],
    attack_1_name: p.attacks[0][0],
    attack_1_dmg: p.attacks[0][1],
    attack_2_name: p.attacks[1][0],
    attack_2_dmg: p.attacks[1][1],
    origin_title: p.origin,
    image_url_base: illustration === 'none' ? null : raw,
    cutout_url_base: illustration === 'cutout' ? CUTOUT[type] : null,
  };
}

// Progression affichée par stade ; une carte archivée est complète.
const PROGRESS: Record<CardStage, [number, number]> = {
  base: [1, 5],
  nv1: [5, 9],
  nv2: [11, 12],
};

function progressFor(stage: CardStage, status: CardStatus): [number, number] {
  const [done, total] = PROGRESS[stage];
  return status === 'ARCHIVED' ? [total, total] : [done, total];
}

export function CardLabClient() {
  const [lighting, setLighting] = useState<Lighting>('auto');
  const [stage, setStage] = useState<CardStage>('base');
  const [status, setStatus] = useState<CardStatus>('HAND');
  const [illustration, setIllustration] = useState<Illustration>('cutout');
  const [holo, setHolo] = useState<HoloMode>('static');
  const [sweep, setSweep] = useState<Sweep>('none');
  const [fullscreen, setFullscreen] = useState<{ type: CardType; rarity: CardRarity } | null>(null);
  const [showBack, setShowBack] = useState(false);
  const [backStress, setBackStress] = useState(false);

  // L'éclairage pose `data-theme` sur <html> (même mécanisme que le réglage de /profil,
  // sans écrire le cookie) et restaure la valeur d'origine au changement et au démontage.
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute('data-theme');
    if (lighting === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', lighting);
    return () => {
      if (previous === null) root.removeAttribute('data-theme');
      else root.setAttribute('data-theme', previous);
    };
  }, [lighting]);

  const [done, total] = progressFor(stage, status);

  // Planche « Prise en main » : LR puis UR Métal avec les réglages courants (stade, statut,
  // illustration). Mémoïsé : la planche réécrit les positions quand `rows` change seulement.
  const sweepRows = useMemo(
    () => [
      { label: 'LR · Métal', card: labCard('METAL', 'LR', status, illustration) },
      { label: 'UR · Métal', card: labCard('METAL', 'UR', status, illustration) },
    ],
    [status, illustration],
  );

  function renderCard(type: CardType, rarity: CardRarity) {
    if (showBack) {
      // Dos (#153, PR c) : projet de 12 quêtes dont 4 cochées, pour voir les trois stades
      // (Base, Nv. 1 réel, Nv. 2 verrouillé). Avec « Dos : pire cas » (#215, PR c) : 10 quêtes
      // cochées sur 12 (trois stades déverrouillés) et trois lores de trois lignes. Le dos
      // remplit son parent : on lui donne le gabarit 5/7 du recto.
      const base = labCard(type, rarity, status, illustration);
      const card = backStress
        ? { ...base, lore_base: BACK_STRESS_LORES[0], lore_nv1: BACK_STRESS_LORES[1], lore_nv2: BACK_STRESS_LORES[2] }
        : base;
      return (
        <div className="relative aspect-[5/7] w-full max-w-[320px]">
          <CardBack card={card} questsCompleted={backStress ? 10 : 4} questsTotal={12} />
        </div>
      );
    }
    return (
      <CardBase
        card={labCard(type, rarity, status, illustration)}
        questsCompleted={done}
        questsTotal={total}
        stage={stage}
        holo={holo}
      />
    );
  }

  function renderFullscreenButton(type: CardType, rarity: CardRarity) {
    return (
      <Button
        variant="quiet"
        onClick={() => setFullscreen({ type, rarity })}
        aria-label={`Plein écran : ${TYPE_LABELS[type]} ${rarity}`}
        className="self-center"
      >
        Plein écran
      </Button>
    );
  }

  return (
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-semibold text-ink">Card Lab</h1>
          <p className="mt-1 text-sm text-muted">
            6 types × 4 raretés, plus 6 petites cartes à 170 px. Le recto ne change pas entre jour et nuit :
            seul l’éclairage de la salle change. Page de dev, absente en prod.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted">
            Éclairage
            <Select value={lighting} onChange={e => setLighting(e.target.value as Lighting)} className="w-auto!">
              {LIGHTING_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </Select>
          </label>

          <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted">
            Stade
            <Select value={stage} onChange={e => setStage(e.target.value as CardStage)} className="w-auto!">
              {STAGE_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </Select>
          </label>

          <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted">
            Statut
            <Select value={status} onChange={e => setStatus(e.target.value as CardStatus)} className="w-auto!">
              {STATUS_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </Select>
          </label>

          <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted">
            Illustration
            <Select
              value={illustration}
              onChange={e => setIllustration(e.target.value as Illustration)}
              className="w-auto!"
            >
              {ILLUSTRATION_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </Select>
          </label>

          <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted">
            Holo
            <Select value={holo} onChange={e => setHolo(e.target.value as HoloMode)} className="w-auto!">
              {HOLO_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </Select>
          </label>

          <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted">
            Planche
            <Select value={sweep} onChange={e => setSweep(e.target.value as Sweep)} className="w-auto!">
              {SWEEP_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </Select>
          </label>

          <CheckboxField
            label="Montrer le dos"
            labelClassName="text-xs font-medium uppercase tracking-wider text-muted"
            checked={showBack}
            onChange={e => setShowBack(e.target.checked)}
          />

          <CheckboxField
            label="Dos : pire cas"
            labelClassName="text-xs font-medium uppercase tracking-wider text-muted"
            checked={backStress}
            onChange={e => setBackStress(e.target.checked)}
          />
        </div>
      </div>

      {sweep !== 'none' && (
        <section className="mb-10">
          <h2 className="font-display text-lg font-semibold text-ink">Prise en main</h2>
          <p className="mt-1 text-sm text-muted">
            Six positions figées de la planche validée : repos en main, puis cinq positions du pointeur.
            Les autres contrôles s’appliquent (éclairage, illustration, donc le repli sans détourage).
          </p>
          <HoldSweepBoard
            rows={sweepRows}
            width={sweep === '200' ? 200 : 306}
            stage={stage}
            questsCompleted={done}
            questsTotal={total}
          />
        </section>
      )}

      <ul
        data-testid="lab-matrix"
        role="list"
        className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4"
      >
        {TYPES.flatMap(type =>
          RARITIES.map(rarity => (
            <li key={`${type}-${rarity}`} className="flex flex-col gap-1.5 rounded-lg bg-surface p-2">
              {renderCard(type, rarity)}
              <span className="text-center text-xs text-muted">
                {TYPE_LABELS[type]} · {rarity}
              </span>
              {renderFullscreenButton(type, rarity)}
            </li>
          )),
        )}
      </ul>

      <h2 className="mt-12 font-display text-lg font-semibold text-ink">Petites cartes (170 px)</h2>
      <p className="mt-1 text-sm text-muted">
        Grille mobile à deux colonnes : mode compact, lore et origine masqués, attaques entières.
      </p>
      <ul data-testid="lab-small" role="list" className="mt-4 flex flex-wrap gap-4">
        {TYPES.map((type, i) => (
          <li key={type} className="flex w-[170px] flex-col gap-1.5 rounded-lg bg-surface p-2">
            {renderCard(type, RARITIES[i % RARITIES.length])}
            <span className="text-center text-xs text-muted">
              {TYPE_LABELS[type]} · {RARITIES[i % RARITIES.length]}
            </span>
            {renderFullscreenButton(type, RARITIES[i % RARITIES.length])}
          </li>
        ))}
      </ul>

      {fullscreen && (
        <CardFullscreen
          card={labCard(fullscreen.type, fullscreen.rarity, status, illustration)}
          questsCompleted={done}
          questsTotal={total}
          stage={stage}
          onClose={() => setFullscreen(null)}
        />
      )}
    </div>
  );
}
