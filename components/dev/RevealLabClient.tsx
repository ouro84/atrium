'use client';

// Banc du reveal (#194, PR a) : rejoue la scène du reveal (RevealScene) avec une
// carte construite en mémoire (fixtures du card-lab) et des délais simulés —
// sans Supabase, sans LLM, sans quota. Il simule le conteneur (RevealOverlay) :
// la carte arrive après le délai des données, l'illustration est « prête »
// après son propre délai (ou au plafond de 45 s, sans illustration). C'est ici
// qu'on juge la mise en scène, par rareté, type et largeur ; la génération
// réelle sur la preview reste le critère d'acceptation.

import { useEffect, useReducer, useState } from 'react';
import { RevealScene } from '@/components/atelier/RevealScene';
import { TYPE_LABELS } from '@/components/card/CardBase';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { labCard, type Illustration } from '@/components/dev/CardLabClient';
import { REVEAL_ART_TIMEOUT_MS, revealReducer, type RevealHint } from '@/lib/reveal';
import { VALID_RARITIES } from '@/lib/rarity';
import type { Card, CardRarity, CardType } from '@/types';

type ArtDelay = '0' | '5000' | 'ceiling';
type Motion = 'auto' | 'reduced';
type Width = 'mobile' | 'desktop';
type HintMode = 'none' | 'type' | 'type-rarity';
type Entrance = 'fade' | 'continuous';

const TYPES = Object.keys(TYPE_LABELS) as CardType[];

const ILLUSTRATION_OPTIONS: { value: Illustration; label: string }[] = [
  { value: 'cutout', label: 'Détourée' },
  { value: 'raw', label: 'Brute' },
  { value: 'none', label: 'Aucune' },
];
const DATA_DELAY_OPTIONS = [
  { value: '0', label: 'Immédiates' },
  { value: '3000', label: '3 s' },
  { value: '10000', label: '10 s' },
];
const ART_DELAY_OPTIONS: { value: ArtDelay; label: string }[] = [
  { value: '0', label: 'Avec les données' },
  { value: '5000', label: '5 s après' },
  { value: 'ceiling', label: 'Plafond (45 s, sans illustration)' },
];

interface RunSettings {
  rarity: CardRarity;
  type: CardType;
  illustration: Illustration;
  dataDelayMs: number;
  artDelay: ArtDelay;
  reducedMotion: boolean | undefined;
  hintMode: HintMode;
  entrance: Entrance;
}

// Une exécution du scénario ; remontée (key) à chaque « Rejouer » ou réglage.
function RevealRun({ rarity, type, illustration, dataDelayMs, artDelay, reducedMotion, hintMode, entrance }: RunSettings) {
  const [phase, dispatch] = useReducer(revealReducer, 'waiting');
  const [card, setCard] = useState<Card | null>(null);

  useEffect(() => {
    const ceiling = artDelay === 'ceiling';
    const built = labCard(type, rarity, 'HAND', ceiling ? 'none' : illustration);
    // Le plafond se compte depuis l'arrivée du cardId (les données), comme dans useRevealArt.
    const readyAt = dataDelayMs + (ceiling ? REVEAL_ART_TIMEOUT_MS : Number(artDelay));
    const timers = [
      setTimeout(() => setCard(built), dataDelayMs),
      setTimeout(() => dispatch('ready'), readyAt),
    ];
    return () => timers.forEach(clearTimeout);
  }, [rarity, type, illustration, dataDelayMs, artDelay]);

  const hint: RevealHint | undefined =
    hintMode === 'none'
      ? undefined
      : hintMode === 'type'
        ? { typeLabel: TYPE_LABELS[type] }
        : { typeLabel: TYPE_LABELS[type], rarity };

  return (
    <RevealScene
      card={card}
      phase={phase}
      reducedMotion={reducedMotion}
      hint={hint}
      entrance={entrance}
      onUnveilEnd={() => dispatch('unveilEnd')}
      onSkipToEnd={() => dispatch('skipToEnd')}
    />
  );
}

export function RevealLabClient() {
  const [rarity, setRarity] = useState<CardRarity>('UR');
  const [type, setType] = useState<CardType>('FIRE');
  const [illustration, setIllustration] = useState<Illustration>('cutout');
  const [dataDelay, setDataDelay] = useState('3000');
  const [artDelay, setArtDelay] = useState<ArtDelay>('0');
  const [motion, setMotion] = useState<Motion>('auto');
  const [width, setWidth] = useState<Width>('mobile');
  const [hintMode, setHintMode] = useState<HintMode>('none');
  const [entrance, setEntrance] = useState<Entrance>('fade');
  const [runId, setRunId] = useState(0);

  const labelClass = 'flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted';
  const dataDelayMs = Number(dataDelay);
  const runKey = [runId, rarity, type, illustration, dataDelay, artDelay, motion, hintMode, entrance].join('-');

  return (
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="mb-6">
        <h1 className="font-display text-xl font-semibold text-ink">Reveal Lab</h1>
        <p className="mt-1 text-sm text-muted">
          Rejoue la scène du reveal de l’Atelier avec une carte en mémoire et des délais simulés. Clic dans la scène
          pendant le dévoilement : saut à l’état final. Page de dev, absente en prod.
        </p>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-4">
        <label className={labelClass}>
          Rareté
          <Select value={rarity} onChange={e => setRarity(e.target.value as CardRarity)} className="w-auto!">
            {VALID_RARITIES.map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Type
          <Select value={type} onChange={e => setType(e.target.value as CardType)} className="w-auto!">
            {TYPES.map(t => (
              <option key={t} value={t}>{TYPE_LABELS[t]}</option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Illustration
          <Select value={illustration} onChange={e => setIllustration(e.target.value as Illustration)} className="w-auto!">
            {ILLUSTRATION_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Données
          <Select value={dataDelay} onChange={e => setDataDelay(e.target.value)} className="w-auto!">
            {DATA_DELAY_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Illustration prête
          <Select value={artDelay} onChange={e => setArtDelay(e.target.value as ArtDelay)} className="w-auto!">
            {ART_DELAY_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Mouvement
          <Select value={motion} onChange={e => setMotion(e.target.value as Motion)} className="w-auto!">
            <option value="auto">Auto (système)</option>
            <option value="reduced">Réduit (forcé)</option>
          </Select>
        </label>
        <label className={labelClass}>
          Indice
          <Select value={hintMode} onChange={e => setHintMode(e.target.value as HintMode)} className="w-auto!">
            <option value="none">Aucun</option>
            <option value="type">Type</option>
            <option value="type-rarity">Type + rareté</option>
          </Select>
        </label>
        <label className={labelClass}>
          Entrée
          <Select value={entrance} onChange={e => setEntrance(e.target.value as Entrance)} className="w-auto!">
            <option value="fade">Fondu</option>
            <option value="continuous">Continue</option>
          </Select>
        </label>
        <label className={labelClass}>
          Largeur
          <Select value={width} onChange={e => setWidth(e.target.value as Width)} className="w-auto!">
            <option value="mobile">Mobile (390 px)</option>
            <option value="desktop">Bureau</option>
          </Select>
        </label>
        <Button variant="secondary" onClick={() => setRunId(id => id + 1)}>
          Rejouer
        </Button>
      </div>

      {/* Bureau : le cadre prend toute la hauteur de l'écran. L'échelle de la scène (1,24 puis
          1,36) suit la hauteur du viewport par media query, pas celle du cadre : un cadre plus
          bas couperait le haut de la carte. Dans l'app, la scène occupe déjà tout l'écran. Il garde
          la couche de l'overlay (modal) de l'app ; la barre du haut n'est plus collante (salles 0b). */}
      <div
        data-testid="reveal-lab-frame"
        className={`relative mx-auto ${width === 'mobile' ? 'h-[min(80vh,760px)]' : 'z-[var(--z-modal)] h-dvh'} max-w-full overflow-hidden rounded-md bg-scrim text-on-scrim`}
        style={{ width: width === 'mobile' ? '390px' : '100%' }}
      >
        <RevealRun
          key={runKey}
          rarity={rarity}
          type={type}
          illustration={illustration}
          dataDelayMs={dataDelayMs}
          artDelay={artDelay}
          reducedMotion={motion === 'reduced' ? true : undefined}
          hintMode={hintMode}
          entrance={entrance}
        />
      </div>
    </div>
  );
}
