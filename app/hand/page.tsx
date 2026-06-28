'use client';

import { CardBase, CardBaseSkeleton } from '@/components/card/CardBase';
import { getStage } from '@/lib/card-evolution';
import type { Card } from '@/types';

const FIRE_CARD: Card = {
  id: '1',
  status: 'HAND',
  type: 'FIRE',
  rarity: 'SSR',
  hp: 80,
  name_base: 'Le Titan des Plans',
  lore_base: "Un colosse encore à l'état brut, ses boulons non serrés grincent à chaque mouvement.",
  name_nv1: "L'Assembleur Méthodique",
  lore_nv1: "Sa structure prend forme. Chaque tiroir clipse avec la précision d'un horloger.",
  name_nv2: 'La Cuisine Forgée',
  lore_nv2: 'Monument domestique. On dit que ses portes ne claquent jamais.',
  attack_1_name: 'Coup de Perceuse',
  attack_1_dmg: 30,
  attack_2_name: 'Serrage Final',
  attack_2_dmg: 50,
};

const WATER_CARD: Card = {
  id: '2',
  status: 'HAND',
  type: 'WATER',
  rarity: 'UR',
  hp: 120,
  name_base: 'Nymphaea Obscura',
  lore_base: 'Une créature des profondeurs qui se nourrit de lumière filtrée.',
  name_nv1: 'Marée des Secrets',
  lore_nv1: 'Ses tentacules cartographient les fonds invisibles à la surface.',
  name_nv2: null,
  lore_nv2: null,
  attack_1_name: 'Vague Primale',
  attack_1_dmg: 40,
  attack_2_name: 'Immersion',
  attack_2_dmg: 70,
};

const LIGHTNING_LR: Card = {
  id: '3',
  status: 'ARCHIVED',
  type: 'LIGHTNING',
  rarity: 'LR',
  hp: 200,
  name_base: 'Archos Primordial',
  lore_base: "L'étincelle qui a précédé le premier mot.",
  name_nv1: 'Archos Éveillé',
  lore_nv1: 'Il parle maintenant. Son premier mot a renversé des arbres.',
  name_nv2: 'Archos Suprême',
  lore_nv2: 'La maîtrise absolue. Même le silence autour de lui crépite.',
  attack_1_name: 'Zénith Électrique',
  attack_1_dmg: 90,
  attack_2_name: 'Foudre Fondatrice',
  attack_2_dmg: 150,
};

const PLANT_DECK: Card = {
  id: '4',
  status: 'DECK',
  type: 'PLANT',
  rarity: 'SR',
  hp: 60,
  name_base: 'Germinal Sauvage',
  lore_base: "Ses racines cherchent l'eau dans le béton même.",
  name_nv1: null,
  lore_nv1: null,
  name_nv2: null,
  lore_nv2: null,
  attack_1_name: 'Vrilles',
  attack_1_dmg: 20,
  attack_2_name: null,
  attack_2_dmg: null,
};

const METAL_BASE: Card = {
  id: '5',
  status: 'HAND',
  type: 'METAL',
  rarity: 'SSR',
  hp: 100,
  name_base: 'Ferox Brut',
  lore_base: "La matière avant la forme. L'outil avant le geste.",
  name_nv1: 'Ferox Poli',
  lore_nv1: 'Chaque surface est un miroir qui refuse de mentir.',
  name_nv2: 'Ferox Intégral',
  lore_nv2: "Rien ne rouille. Rien ne plie. Rien ne s'excuse.",
  attack_1_name: 'Impact Brut',
  attack_1_dmg: 35,
  attack_2_name: 'Tranche Froide',
  attack_2_dmg: 55,
};

export default function HandPage() {
  return (
    <main className="min-h-screen bg-void p-6 md:p-10">
      <h1 className="font-display text-ink text-xl font-semibold mb-8 tracking-tight">
        CardBase — Prévisualisation
      </h1>

      {/* All card types / states */}
      <section className="mb-10">
        <p className="font-display text-muted text-xs uppercase tracking-widest mb-4">Main active (HAND)</p>
        <div className="flex flex-wrap gap-6">
          <div className="w-[240px]">
            <p className="font-display text-muted text-xs mb-2">FIRE SSR — Base (2/10)</p>
            <CardBase card={FIRE_CARD} questsCompleted={2} questsTotal={10} stage={getStage(2, 10)} />
          </div>
          <div className="w-[240px]">
            <p className="font-display text-muted text-xs mb-2">FIRE SSR — Nv. 1 (5/10)</p>
            <CardBase card={FIRE_CARD} questsCompleted={5} questsTotal={10} stage={getStage(5, 10)} />
          </div>
          <div className="w-[240px]">
            <p className="font-display text-muted text-xs mb-2">FIRE SSR — Nv. 2 (12/15)</p>
            <CardBase card={FIRE_CARD} questsCompleted={12} questsTotal={15} stage={getStage(12, 15)} />
          </div>
          <div className="w-[240px]">
            <p className="font-display text-muted text-xs mb-2">WATER UR — Nv. 1 (6/8)</p>
            <CardBase card={WATER_CARD} questsCompleted={6} questsTotal={8} stage={getStage(6, 8)} />
          </div>
          <div className="w-[240px]">
            <p className="font-display text-muted text-xs mb-2">METAL SSR — Base (1/12)</p>
            <CardBase card={METAL_BASE} questsCompleted={1} questsTotal={12} stage={getStage(1, 12)} />
          </div>
        </div>
      </section>

      <section className="mb-10">
        <p className="font-display text-muted text-xs uppercase tracking-widest mb-4">Shiny (ARCHIVED 100%)</p>
        <div className="flex flex-wrap gap-6">
          <div className="w-[240px]">
            <p className="font-display text-muted text-xs mb-2">LIGHTNING LR — Shiny</p>
            <CardBase card={LIGHTNING_LR} questsCompleted={10} questsTotal={10} stage="shiny" />
          </div>
          <div className="w-[240px]">
            <p className="font-display text-muted text-xs mb-2">FIRE SSR — Shiny</p>
            <CardBase card={{ ...FIRE_CARD, status: 'ARCHIVED' }} questsCompleted={15} questsTotal={15} stage="shiny" />
          </div>
        </div>
      </section>

      <section className="mb-10">
        <p className="font-display text-muted text-xs uppercase tracking-widest mb-4">Deck gelé (DECK)</p>
        <div className="flex flex-wrap gap-6">
          <div className="w-[240px]">
            <p className="font-display text-muted text-xs mb-2">PLANT SR — DECK</p>
            <CardBase card={PLANT_DECK} questsCompleted={0} questsTotal={3} stage={getStage(0, 3)} />
          </div>
        </div>
      </section>

      <section className="mb-10">
        <p className="font-display text-muted text-xs uppercase tracking-widest mb-4">Squelettes (chargement)</p>
        <div className="flex flex-wrap gap-6">
          <div className="w-[240px]">
            <CardBaseSkeleton />
          </div>
          <div className="w-[240px]">
            <CardBaseSkeleton />
          </div>
        </div>
      </section>

      <section>
        <p className="font-display text-muted text-xs uppercase tracking-widest mb-4">Mobile — max-width 320px</p>
        <div className="max-w-[320px]">
          <CardBase card={FIRE_CARD} questsCompleted={7} questsTotal={10} stage={getStage(7, 10)} onClick={() => {}} />
        </div>
      </section>
    </main>
  );
}
