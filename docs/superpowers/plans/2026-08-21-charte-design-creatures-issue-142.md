# Charte de design des créatures — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le choix libre d'espèce par une charte de design de créature appliquée en code — deux axes tirés par hash (famille, registre), 72 archétypes, un suffixe de style fonction du stade et du registre, et une identité de créature fusionnée aux trois prompts de stade.

**Architecture:** Un module pur `lib/creature-design.ts` porte les types, la table d'archétypes et les deux tirages déterministes. `lib/image-gen.ts` transforme sa constante `STYLE_SUFFIX` en fonction `buildStyleSuffix(stage, register, family)`. `lib/gemini.ts` reçoit la famille et le registre, restreint le LLM aux 3 archétypes de la case et lui demande un nouveau champ requis `creature_identity`. `lib/card-creation.ts` résout le design, fusionne l'identité dans les trois colonnes de prompt à l'insert, et journalise le tirage. Deux colonnes `origin_*` nullables persistent la surcharge utilisateur pour que `regenerateCard` rejoue la même créature.

**Tech Stack:** Next.js 16 App Router, TypeScript strict, Vitest, Supabase (Postgres + RLS), `@google/genai`, `sharp`.

**Spec:** `docs/superpowers/specs/2026-08-21-charte-design-creatures-issue-142-design.md`

## Global Constraints

- Toujours répondre en français à l'utilisateur ; le code, les commits et les identifiants restent en anglais.
- TypeScript strict. Interdiction de contourner un typage avec `any`.
- Logique métier dans `lib/`, UI dans `app/` et `components/`.
- Jamais de `try/catch` vide : toute erreur capturée est loggée ou affichée.
- Branche de travail : `feat/charte-design-creatures`. Jamais de commit direct sur `main`.
- Format de commit : `type: description courte` (`feat:`, `fix:`, `chore:`, `refactor:`, `test:`, `docs:`).
- Ne jamais renommer `pickCard` / `pauseCard` / `deleteCard`.
- Les champs `name_nvX` / `lore_nvX` / `image_prompt_nvX` sont **omis** par palier, jamais `null` (issue #89, seuils `STAGE_UNLOCK_THRESHOLDS.nv1 = 4` et `.nv2 = 10`), et doivent rester cohérents en triplet (issue #92). Aucune tâche de ce plan ne change ces règles.
- Plafond dur du prompt image : **500 tokens** pour `creature_identity` + `image_prompt_stage` + suffixe, cible ~300. `FLUX.1-schnell` (provider Hugging Face) plafonne T5 à 256 tokens par défaut et tronque silencieusement ; Cloudflare applique `prompt.slice(0, 2048)` qui mange la fin. Les clauses sont donc ordonnées par importance décroissante.
- Pas de 4ᵉ stade, pas d'`image_prompt_shiny` / `image_url_shiny`. Shiny reste l'habillage CSS de rareté (`getShineTier`, issue #53).
- Ne pas toucher au cadrage : `normalizeToCardArt`, `CARD_ART_WIDTH = 1024`, `CARD_ART_HEIGHT = 720`, `position: sharp.strategy.attention`.
- Commandes : `npm run test:run` (Vitest complet), `npx vitest run <fichier>` (ciblé), `npm run lint`, `npx tsc --noEmit`.
- **Aucune stack Supabase locale sur cette machine** : `supabase/config.toml` est absent et Docker n'est pas installé. `supabase start`, `supabase db reset` et `--local` sont hors de portée. Le CLI est lié au projet **distant**, partagé entre le dev et la production — toute écriture de schéma est une écriture de production, donc une action de l'utilisateur, jamais de l'agent. Seul `npx supabase db push --dry-run --linked` est autorisé sans accord. Le SQL est validé par la CI (`.github/workflows/rls.yml`, déclenchée sur `supabase/**`, qui monte une stack éphémère).

---

### Task 1: Module pur `lib/creature-design.ts`

**Files:**
- Create: `lib/creature-design.ts`
- Test: `lib/creature-design.test.ts`

**Interfaces:**
- Consumes: `CardType` depuis `@/types`.
- Produces:
  - `type CreatureFamily = 'animal-reel' | 'animal-fantastique' | 'objet-mecanique' | 'mineral-elemental'`
  - `type CreatureRegister = 'mignon' | 'brut' | 'noble'`
  - `const CREATURE_FAMILIES: readonly CreatureFamily[]`
  - `const CREATURE_REGISTERS: readonly CreatureRegister[]`
  - `const CREATURE_ARCHETYPES: Record<CardType, Record<CreatureFamily, readonly string[]>>`
  - `function isValidCreatureFamily(v: unknown): v is CreatureFamily`
  - `function isValidCreatureRegister(v: unknown): v is CreatureRegister`
  - `type CreatureDesign = { family: CreatureFamily; register: CreatureRegister; archetypes: readonly string[] }`
  - `function resolveCreatureDesign(args: { title: string; element: CardType; familyOverride?: CreatureFamily | null; registerOverride?: CreatureRegister | null }): CreatureDesign`

- [ ] **Step 1: Écrire les tests qui échouent**

Créer `lib/creature-design.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import {
  CREATURE_ARCHETYPES,
  CREATURE_FAMILIES,
  CREATURE_REGISTERS,
  isValidCreatureFamily,
  isValidCreatureRegister,
  resolveCreatureDesign,
} from '@/lib/creature-design';
import type { CardType } from '@/types';

const ELEMENTS: CardType[] = ['FIRE', 'WATER', 'LIGHTNING', 'PLANT', 'EARTH', 'METAL'];

describe('CREATURE_ARCHETYPES', () => {
  it('U-142-01 : couvre les 24 cases avec exactement 3 archétypes chacune', () => {
    for (const element of ELEMENTS) {
      for (const family of CREATURE_FAMILIES) {
        expect(CREATURE_ARCHETYPES[element][family]).toHaveLength(3);
      }
    }
  });

  it('U-142-02 : aucun archétype vide ni dupliqué dans une même case', () => {
    for (const element of ELEMENTS) {
      for (const family of CREATURE_FAMILIES) {
        const list = CREATURE_ARCHETYPES[element][family];
        expect(list.every(a => a.trim().length > 0)).toBe(true);
        expect(new Set(list).size).toBe(list.length);
      }
    }
  });
});

describe('gardes de domaine', () => {
  it('U-142-03 : accepte les valeurs du domaine et rejette le reste', () => {
    expect(isValidCreatureFamily('objet-mecanique')).toBe(true);
    expect(isValidCreatureFamily('animal')).toBe(false);
    expect(isValidCreatureFamily(null)).toBe(false);
    expect(isValidCreatureRegister('brut')).toBe(true);
    expect(isValidCreatureRegister('mignonne')).toBe(false);
    expect(isValidCreatureRegister(42)).toBe(false);
  });
});

describe('resolveCreatureDesign', () => {
  it('U-142-04 : déterministe pour un même couple (titre, élément)', () => {
    const a = resolveCreatureDesign({ title: 'Refaire le garage', element: 'EARTH' });
    const b = resolveCreatureDesign({ title: 'Refaire le garage', element: 'EARTH' });
    expect(a).toEqual(b);
  });

  it('U-142-05 : insensible à la casse et aux espaces de bord', () => {
    const a = resolveCreatureDesign({ title: 'Refaire le garage', element: 'EARTH' });
    const b = resolveCreatureDesign({ title: '  REFAIRE LE GARAGE  ', element: 'EARTH' });
    expect(a).toEqual(b);
  });

  it('U-142-06 : le même titre sur deux éléments peut donner un design différent', () => {
    const results = ELEMENTS.map(e => resolveCreatureDesign({ title: 'Refaire le garage', element: e }));
    const distinct = new Set(results.map(r => `${r.family}/${r.register}`));
    expect(distinct.size).toBeGreaterThan(1);
  });

  it('U-142-07 : retourne les 3 archétypes de la case résolue', () => {
    const d = resolveCreatureDesign({ title: 'Monter une étagère', element: 'METAL' });
    expect(d.archetypes).toEqual(CREATURE_ARCHETYPES.METAL[d.family]);
  });

  it('U-142-08 : la surcharge écrase le tirage, indépendamment sur chaque axe', () => {
    const forcedFamily = resolveCreatureDesign({
      title: 'Refaire le garage',
      element: 'EARTH',
      familyOverride: 'objet-mecanique',
    });
    expect(forcedFamily.family).toBe('objet-mecanique');
    expect(forcedFamily.archetypes).toEqual(CREATURE_ARCHETYPES.EARTH['objet-mecanique']);

    const forcedRegister = resolveCreatureDesign({
      title: 'Refaire le garage',
      element: 'EARTH',
      registerOverride: 'noble',
    });
    expect(forcedRegister.register).toBe('noble');
    expect(forcedRegister.family).toBe(
      resolveCreatureDesign({ title: 'Refaire le garage', element: 'EARTH' }).family
    );
  });

  it('U-142-09 : une surcharge nulle ou absente laisse le tirage décider', () => {
    const drawn = resolveCreatureDesign({ title: 'Tailler la haie', element: 'PLANT' });
    const withNulls = resolveCreatureDesign({
      title: 'Tailler la haie',
      element: 'PLANT',
      familyOverride: null,
      registerOverride: null,
    });
    expect(withNulls).toEqual(drawn);
  });

  it('U-142-10 : distribution des familles proche de l’uniforme sur 1000 titres', () => {
    const counts: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) {
      const d = resolveCreatureDesign({
        title: `projet numéro ${i} sur le chantier`,
        element: ELEMENTS[i % ELEMENTS.length],
      });
      counts[d.family] = (counts[d.family] ?? 0) + 1;
    }
    expect(Object.keys(counts)).toHaveLength(4);
    for (const family of CREATURE_FAMILIES) {
      expect(counts[family]).toBeGreaterThanOrEqual(200);
      expect(counts[family]).toBeLessThanOrEqual(300);
    }
  });

  it('U-142-11 : distribution des registres conforme aux poids 4/3/3 sur 1000 titres', () => {
    const counts: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) {
      const d = resolveCreatureDesign({
        title: `projet numéro ${i} sur le chantier`,
        element: ELEMENTS[i % ELEMENTS.length],
      });
      counts[d.register] = (counts[d.register] ?? 0) + 1;
    }
    expect(Object.keys(counts)).toHaveLength(3);
    expect(counts.mignon).toBeGreaterThanOrEqual(340);
    expect(counts.mignon).toBeLessThanOrEqual(460);
    expect(counts.brut).toBeGreaterThanOrEqual(250);
    expect(counts.brut).toBeLessThanOrEqual(350);
    expect(counts.noble).toBeGreaterThanOrEqual(250);
    expect(counts.noble).toBeLessThanOrEqual(350);
  });

  it('U-142-12 : les deux axes ne sont pas corrélés (sels distincts)', () => {
    const pairs = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const d = resolveCreatureDesign({ title: `chantier ${i}`, element: 'WATER' });
      pairs.add(`${d.family}/${d.register}`);
    }
    // 4 familles x 3 registres = 12 couples possibles ; un tirage corrélé
    // n'en produirait que 3 ou 4.
    expect(pairs.size).toBeGreaterThanOrEqual(10);
  });
});
```

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run lib/creature-design.test.ts`
Expected: FAIL — `Failed to resolve import "@/lib/creature-design"`

- [ ] **Step 3: Écrire l'implémentation**

Créer `lib/creature-design.ts` :

```ts
// lib/creature-design.ts
// Charte de design des créatures (issue #142). Module PUR : ni Supabase, ni
// réseau, ni variable d'environnement — il est appelé aussi bien depuis la
// route de génération que depuis les Server Actions de retry.
//
// Deux axes orthogonaux, tirés en code et non par le LLM :
//   - `family`   : ce QUE la créature est (animal réel, animal fantastique,
//                  objet-mécanique, minéral-élémental). Pilote la liste
//                  d'archétypes proposée au LLM et le mécanisme d'escalade.
//   - `register` : COMMENT elle est traitée (mignon, brut, noble). Pilote le
//                  suffixe de style, jamais la liste d'archétypes.
//
// Pourquoi en code et pas dans le prompt : l'issue #131 avait laissé le choix
// de l'espèce au LLM avec une consigne de diversité en prose. Résultat observé
// en usage réel, trois cartes sur quatre étaient un insecte. Un modèle à
// température basse a un favori dans une liste plate et y reste. Le tirage par
// hash est déterministe, testable et gratuit.

import type { CardType } from '@/types';

export type CreatureFamily =
  | 'animal-reel'
  | 'animal-fantastique'
  | 'objet-mecanique'
  | 'mineral-elemental';

export type CreatureRegister = 'mignon' | 'brut' | 'noble';

export const CREATURE_FAMILIES: readonly CreatureFamily[] = [
  'animal-reel',
  'animal-fantastique',
  'objet-mecanique',
  'mineral-elemental',
];

export const CREATURE_REGISTERS: readonly CreatureRegister[] = ['mignon', 'brut', 'noble'];

// Poids du registre : 4/3/3. « mignon » reste le plus probable sans dominer —
// la spec (§ 4.7) montre que le corpus Pokémon compte de nombreuses lignes qui
// ne sont mignonnes à aucun stade (Racaillou, Onix, Voltorbe, Cacturne).
const REGISTER_SLOTS: readonly CreatureRegister[] = [
  'mignon',
  'mignon',
  'mignon',
  'mignon',
  'brut',
  'brut',
  'brut',
  'noble',
  'noble',
  'noble',
];

// 24 cases (6 éléments x 4 familles), 3 archétypes chacune. Le typage
// `Record<CardType, Record<CreatureFamily, ...>>` fait échouer la compilation
// si un 7e élément ou une 5e famille est ajouté sans peupler les cases.
// Un archétype hors de la case résolue est interdit côté prompt.
export const CREATURE_ARCHETYPES: Record<CardType, Record<CreatureFamily, readonly string[]>> = {
  FIRE: {
    'animal-reel': ['salamandre', 'chien de meute', 'taureau'],
    'animal-fantastique': ['dragonnet', 'phénix', 'chimère à crinière de flammes'],
    'objet-mecanique': ['forge ambulante', 'lanterne-braise', 'chaudron animé'],
    'mineral-elemental': ['coulée de lave vivante', 'braise incandescente', 'obsidienne fissurée'],
  },
  WATER: {
    'animal-reel': ['poisson', 'grenouille', 'tortue aquatique'],
    'animal-fantastique': ['serpent de mer', 'hippocampe royal', 'kraken miniature'],
    'objet-mecanique': ['pompe à eau animée', 'scaphandre vivant', 'arrosoir de cuivre'],
    'mineral-elemental': ['coquillage nacré', 'méduse translucide', 'corail vivant'],
  },
  LIGHTNING: {
    'animal-reel': ['rongeur', 'oiseau rapace', 'félin véloce'],
    'animal-fantastique': ['dragon de foudre', 'oiseau-tonnerre', 'lièvre-éclair à cornes'],
    'objet-mecanique': ['bobine électrique', 'ampoule animée', 'dynamo sur pattes'],
    'mineral-elemental': ['noyau de plasma', 'quartz électrostatique', 'sphère de foudre'],
  },
  PLANT: {
    'animal-reel': ['reptile feuillu', 'petit mammifère mousseux', 'insecte-feuille'],
    'animal-fantastique': ['dryade animale', 'cerf à ramure fleurie', 'dragonnet de lianes'],
    'objet-mecanique': ['arrosoir animé', 'sécateur vivant', 'pot de terre cuite sur pattes'],
    'mineral-elemental': ['champignon ambulant', 'bourgeon flottant', 'cactus vivant'],
  },
  EARTH: {
    'animal-reel': ['blaireau fouisseur', 'sanglier cuirassé', 'pangolin'],
    'animal-fantastique': ['dinosaure cuirassé', 'golem-bête', 'tortue-montagne'],
    'objet-mecanique': ['pelle animée', 'brouette vivante', 'marteau-tailleur sur pattes'],
    'mineral-elemental': ['amas de galets', 'totem de pierre', 'cristal de géode'],
  },
  METAL: {
    'animal-reel': [
      "hérisson à piquants d'acier",
      "crabe à pinces d'acier",
      'oiseau à plumage de tôle',
    ],
    'animal-fantastique': ["dragon d'acier", 'griffon blindé', 'mante-lame'],
    'objet-mecanique': ['automate à engrenages', 'boîte à outils animée', 'clé à molette vivante'],
    'mineral-elemental': ['noyau magnétique', 'lingot vivant', 'aimant à âme'],
  },
};

export function isValidCreatureFamily(v: unknown): v is CreatureFamily {
  return typeof v === 'string' && (CREATURE_FAMILIES as readonly string[]).includes(v);
}

export function isValidCreatureRegister(v: unknown): v is CreatureRegister {
  return typeof v === 'string' && (CREATURE_REGISTERS as readonly string[]).includes(v);
}

export type CreatureDesign = {
  family: CreatureFamily;
  register: CreatureRegister;
  archetypes: readonly string[];
};

// FNV-1a 32 bits. Choisi pour être court, sans dépendance, et stable dans le
// temps : la valeur ne doit jamais changer entre deux versions du code, sinon
// une carte régénérée changerait de créature.
function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

// Deux sels distincts pour que les deux axes ne soient pas corrélés : sans
// cela, une famille donnée entraînerait toujours le même registre.
function drawKey(salt: string, element: CardType, title: string): string {
  return `${salt}:${element}:${title.trim().toLowerCase()}`;
}

export function resolveCreatureDesign(args: {
  title: string;
  element: CardType;
  familyOverride?: CreatureFamily | null;
  registerOverride?: CreatureRegister | null;
}): CreatureDesign {
  const { title, element, familyOverride, registerOverride } = args;

  const family =
    familyOverride != null
      ? familyOverride
      : CREATURE_FAMILIES[hashString(drawKey('family', element, title)) % CREATURE_FAMILIES.length];

  const register =
    registerOverride != null
      ? registerOverride
      : REGISTER_SLOTS[hashString(drawKey('register', element, title)) % REGISTER_SLOTS.length];

  return { family, register, archetypes: CREATURE_ARCHETYPES[element][family] };
}
```

- [ ] **Step 4: Lancer les tests pour vérifier qu'ils passent**

Run: `npx vitest run lib/creature-design.test.ts`
Expected: PASS — 12 tests

- [ ] **Step 5: Vérifier types et lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: aucune erreur

- [ ] **Step 6: Commit**

```bash
git add lib/creature-design.ts lib/creature-design.test.ts
git commit -m "feat: module de charte de design des créatures (famille, registre, 72 archétypes)"
```

---

### Task 2: Migration et persistance de la surcharge

Deux colonnes `origin_*` nullables, sur le pattern de `origin_rarity_override` / `origin_duration_hours` / `origin_comment` (issue #20). Nécessaires parce que `regenerateCard` (`lib/actions.ts:257`) rejoue une carte depuis ses colonnes `origin_*` : sans elles, régénérer une carte dont l'utilisateur avait forcé la famille produirait une autre créature.

**Files:**
- Create: `supabase/migrations/20260821000000_creature_design_overrides.sql`
- Modify: `types/index.ts:33-36` (bloc `origin_*` du type `Card`)
- Modify: `lib/gemini.ts:21-25` (type `GenerateOptions`)
- Modify: `lib/actions.ts:257-320` (`regenerateCard`)
- Test: `lib/actions.test.ts`

**Interfaces:**
- Consumes: `CreatureFamily`, `CreatureRegister` (Task 1).
- Produces:
  - Colonnes `cards.origin_creature_family` et `cards.origin_creature_register` (`text`, nullable, contraintes `check`).
  - `Card.origin_creature_family?: CreatureFamily | null`, `Card.origin_creature_register?: CreatureRegister | null`.
  - `GenerateOptions.creatureFamily?: CreatureFamily | null`, `GenerateOptions.creatureRegister?: CreatureRegister | null`.

- [ ] **Step 1: Écrire la migration**

Créer `supabase/migrations/20260821000000_creature_design_overrides.sql` :

```sql
-- Issue #142 : surcharge utilisateur de la famille et du registre de créature.
-- Mêmes semantiques que les colonnes origin_* de l'issue #20 : null = la valeur
-- a été tirée en code (re-dérivable par hash depuis origin_title + type), non
-- null = l'utilisateur l'a forcée au Labo et regenerateCard doit la rejouer.
alter table public.cards
  add column if not exists origin_creature_family text,
  add column if not exists origin_creature_register text;

alter table public.cards
  add constraint cards_origin_creature_family_check
  check (
    origin_creature_family is null
    or origin_creature_family in ('animal-reel', 'animal-fantastique', 'objet-mecanique', 'mineral-elemental')
  );

alter table public.cards
  add constraint cards_origin_creature_register_check
  check (
    origin_creature_register is null
    or origin_creature_register in ('mignon', 'brut', 'noble')
  );

comment on column public.cards.origin_creature_family is
  'Issue #142 — famille de créature forcée au Labo. Null = tirée par hash(origin_title, type).';
comment on column public.cards.origin_creature_register is
  'Issue #142 — registre de créature forcé au Labo. Null = tiré par hash(origin_title, type).';
```

- [ ] **Step 2: Vérifier la migration SANS l'appliquer**

**Il n'y a pas de stack Supabase locale sur cette machine** : `supabase/config.toml` est absent et Docker n'est pas installé, donc `supabase start` et `supabase db reset` sont impossibles. Le CLI est installé et **lié au projet distant** (`supabase/.temp/linked-project.json`) — et ce projet distant est partagé entre le dev et la production. Appliquer la migration est donc une **écriture sur la base de production**.

Ne l'applique pas. Vérifie seulement ce qui serait appliqué :

Run: `npx supabase db push --dry-run --linked`
Expected: la sortie liste `20260821000000_creature_design_overrides.sql` comme seule migration en attente, et n'écrit rien

Si la sortie liste d'autres migrations en attente, **arrête-toi et signale-le** : cela veut dire que la base distante est en retard sur le dépôt, ce qui est un problème à traiter avant celui-ci.

La validation réelle du SQL est faite par la CI : `.github/workflows/rls.yml` se déclenche sur `supabase/**`, crée une stack éphémère (`supabase init` puis `supabase start` avec Docker) et applique toutes les migrations. Une erreur de syntaxe ou de contrainte y sera donc détectée à la première push.

**L'application sur la base distante est une action de l'utilisateur**, planifiée en Task 9 Step 0. Les tâches 3 à 8 n'en ont pas besoin : leurs tests mockent entièrement Supabase (`lib/__tests__/supabase-mock.ts`).

- [ ] **Step 3: Écrire le test qui échoue**

Ajouter dans `lib/actions.test.ts`, dans le describe existant qui couvre `regenerateCard` :

```ts
it('U-142-13 : regenerateCard rejoue la famille et le registre forcés', async () => {
  const supabase = makeSupabase([
    {
      data: {
        category: 'Bricolage',
        origin_title: 'Refaire le garage',
        origin_rarity_override: null,
        origin_duration_hours: null,
        origin_comment: null,
        origin_creature_family: 'objet-mecanique',
        origin_creature_register: 'noble',
        user_id: 'user-1',
      },
      error: null,
    },
    { data: { element: 'EARTH' }, error: null },
  ]);

  await regenerateCard('card-1');

  expect(createCardRecordMock).toHaveBeenCalledWith(
    expect.anything(),
    'user-1',
    'Refaire le garage',
    'Bricolage',
    'EARTH',
    expect.objectContaining({
      creatureFamily: 'objet-mecanique',
      creatureRegister: 'noble',
    })
  );
});
```

Aligner le mock `makeSupabase` et le nom du mock de `createCardRecord` sur ce qui existe déjà dans le fichier : la file `responses` est consommée dans l'ordre des requêtes émises (`lib/__tests__/supabase-mock.ts`). Si le describe existant ne mocke pas `createCardRecord`, réutiliser tel quel le mécanisme déjà en place pour les autres assertions de `regenerateCard`.

- [ ] **Step 4: Lancer le test pour vérifier qu'il échoue**

Run: `npx vitest run lib/actions.test.ts -t "U-142-13"`
Expected: FAIL — `creatureFamily` absent de l'objet d'options

- [ ] **Step 5: Étendre les types**

Dans `types/index.ts`, à la suite du bloc `origin_*` du type `Card` :

```ts
  origin_creature_family?: CreatureFamily | null;
  origin_creature_register?: CreatureRegister | null;
```

Ajouter l'import en tête de fichier :

```ts
import type { CreatureFamily, CreatureRegister } from '@/lib/creature-design';
```

Note pour le relecteur : cet import crée un cycle `types/index.ts` ↔ `lib/creature-design.ts`. Il est **sans effet à l'exécution** — les deux sens sont des `import type`, effacés à la compilation, aucun `require` n'est émis. Ne pas « corriger » ce cycle en dupliquant les deux unions de chaînes dans `types/index.ts`.

Dans `lib/gemini.ts`, étendre `GenerateOptions` :

```ts
export type GenerateOptions = {
  comment?: string | null;
  rarity?: CardRarity | null;
  durationHours?: number | null;
  // Issue #142 : surcharge des deux axes de design. Null ou absent = tirage
  // par hash dans resolveCreatureDesign (lib/creature-design.ts).
  creatureFamily?: CreatureFamily | null;
  creatureRegister?: CreatureRegister | null;
};
```

Et l'import correspondant :

```ts
import type { CreatureFamily, CreatureRegister } from '@/lib/creature-design';
```

- [ ] **Step 6: Câbler `regenerateCard`**

Dans `lib/actions.ts`, ajouter les deux colonnes au `select` (ligne 257) :

```ts
    .select('category, origin_title, origin_rarity_override, origin_duration_hours, origin_comment, origin_creature_family, origin_creature_register, user_id')
```

Étendre le type de la ligne lue (lignes 265-268) :

```ts
    origin_creature_family: CreatureFamily | null;
    origin_creature_register: CreatureRegister | null;
```

Et l'objet d'options passé à `createCardRecord` (lignes 318-320) :

```ts
    rarity: card.origin_rarity_override,
    durationHours: card.origin_duration_hours,
    comment: card.origin_comment,
    creatureFamily: card.origin_creature_family,
    creatureRegister: card.origin_creature_register,
```

Ajouter l'import de type en tête de `lib/actions.ts` :

```ts
import type { CreatureFamily, CreatureRegister } from '@/lib/creature-design';
```

- [ ] **Step 7: Lancer les tests pour vérifier qu'ils passent**

Run: `npx vitest run lib/actions.test.ts && npx tsc --noEmit && npm run lint`
Expected: PASS, aucune erreur de type ni de lint

- [ ] **Step 8: Commit**

```bash
git add supabase/migrations/20260821000000_creature_design_overrides.sql types/index.ts lib/gemini.ts lib/actions.ts lib/actions.test.ts
git commit -m "feat: persiste la surcharge famille/registre pour la régénération de carte"
```

---

### Task 3: `buildStyleSuffix` et câblage de la cascade image

**Files:**
- Modify: `lib/image-gen.ts:22-34` (remplace la constante `STYLE_SUFFIX`), `lib/image-gen.ts:196-217` (`generateCardImage`)
- Modify: `lib/image-storage.ts:12` (source du type `ImageStage`), `lib/image-storage.ts:45-80` (`generateAndStoreCardImages`)
- Modify: `lib/actions.ts:183-222` (`regenerateCardImage`)
- Modify: `lib/card-creation.ts:110-135` (bloc `after()`)
- Test: `lib/image-gen.test.ts`, `lib/actions.test.ts`

**Interfaces:**
- Consumes: `CreatureDesign`, `CreatureFamily`, `CreatureRegister`, `resolveCreatureDesign` (Task 1) ; colonnes `origin_creature_*` (Task 2).
- Produces:
  - `type ImageStage = 'base' | 'nv1' | 'nv2'` déplacé dans `lib/image-gen.ts` (module pur), re-exporté par `lib/image-storage.ts` pour ne casser aucun importateur.
  - `type StyleContext = { stage: ImageStage; register: CreatureRegister; family: CreatureFamily }`
  - `function buildStyleSuffix(ctx: StyleContext): string`
  - `const STYLE_SUFFIX_MAX_CHARS = 900`
  - `generateCardImage(prompt: string, ctx: StyleContext): Promise<ImageGenResult>`
  - `generateAndStoreCardImages(supabase, cardId, prompts, design: { family; register }): Promise<ImageUrlUpdates>`

- [ ] **Step 1: Écrire les tests qui échouent**

Ajouter dans `lib/image-gen.test.ts` :

```ts
import {
  buildStyleSuffix,
  STYLE_SUFFIX_MAX_CHARS,
  type StyleContext,
} from '@/lib/image-gen';
import { CREATURE_FAMILIES, CREATURE_REGISTERS } from '@/lib/creature-design';

const STAGES = ['base', 'nv1', 'nv2'] as const;

describe('buildStyleSuffix', () => {
  it('U-142-14 : contient le socle invariant quels que soient le stade et le registre', () => {
    for (const stage of STAGES) {
      for (const register of CREATURE_REGISTERS) {
        const suffix = buildStyleSuffix({ stage, register, family: 'animal-reel' });
        expect(suffix).toContain('single creature, full body, three-quarter view');
        expect(suffix).toContain('two dominant colors plus one saturated accent');
        expect(suffix).toContain('generous headroom above the head');
        expect(suffix).toContain('subject never touching the frame edges');
      }
    }
  });

  it('U-142-15 : le registre mignon décrit une tête surdimensionnée en base, plus petite en nv2', () => {
    const base = buildStyleSuffix({ stage: 'base', register: 'mignon', family: 'animal-reel' });
    const nv2 = buildStyleSuffix({ stage: 'nv2', register: 'mignon', family: 'animal-reel' });
    expect(base).toContain('oversized head larger than the torso');
    expect(nv2).toContain('head much smaller than the body');
    expect(nv2).not.toContain('oversized head larger than the torso');
  });

  it('U-142-16 : le registre brut n’est mignon à aucun stade', () => {
    for (const stage of STAGES) {
      const suffix = buildStyleSuffix({ stage, register: 'brut', family: 'mineral-elemental' });
      expect(suffix).not.toContain('oversized head');
      expect(suffix).not.toContain('smiling');
    }
    expect(buildStyleSuffix({ stage: 'base', register: 'brut', family: 'mineral-elemental' })).toContain(
      'small narrowed eyes under a heavy brow'
    );
  });

  it('U-142-17 : le registre noble remplace le visage par une géométrie symétrique', () => {
    const suffix = buildStyleSuffix({ stage: 'base', register: 'noble', family: 'objet-mecanique' });
    expect(suffix).toContain('no facial expression');
    expect(suffix).toContain('strict bilateral symmetry');
  });

  it('U-142-18 : la clause d’escalade dépend de la famille et n’existe pas en base', () => {
    expect(buildStyleSuffix({ stage: 'base', register: 'mignon', family: 'objet-mecanique' })).not.toContain(
      'additional identical modules'
    );
    expect(buildStyleSuffix({ stage: 'nv1', register: 'mignon', family: 'objet-mecanique' })).toContain(
      'additional identical modules fused to the body'
    );
    expect(buildStyleSuffix({ stage: 'nv2', register: 'mignon', family: 'animal-reel' })).toContain(
      'a new large appendage breaking the outline'
    );
    expect(buildStyleSuffix({ stage: 'nv2', register: 'mignon', family: 'mineral-elemental' })).toContain(
      'hardened geometry, layered plates and spikes'
    );
  });

  it('U-142-19 : les 36 combinaisons respectent le plafond de longueur', () => {
    for (const stage of STAGES) {
      for (const register of CREATURE_REGISTERS) {
        for (const family of CREATURE_FAMILIES) {
          const ctx: StyleContext = { stage, register, family };
          expect(buildStyleSuffix(ctx).length).toBeLessThanOrEqual(STYLE_SUFFIX_MAX_CHARS);
        }
      }
    }
  });
});
```

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run lib/image-gen.test.ts`
Expected: FAIL — `buildStyleSuffix is not exported`

- [ ] **Step 3: Remplacer la constante par la fonction**

Dans `lib/image-gen.ts`, supprimer la constante `STYLE_SUFFIX` (lignes 22-34) et la remplacer par :

```ts
import type { CreatureFamily, CreatureRegister } from '@/lib/creature-design';

// Le stade vit ici (module pur) et non dans lib/image-storage.ts, qui dépend
// de Supabase — lib/image-gen.ts ne doit importer que du pur.
export type ImageStage = 'base' | 'nv1' | 'nv2';

export type StyleContext = {
  stage: ImageStage;
  register: CreatureRegister;
  family: CreatureFamily;
};

// RG-13 et RG-15 : la charte de rendu est appliquée en code, jamais déléguée
// au LLM. Elle est universelle — la spec (§ 3) mesure 5 couleurs dominantes et
// un remplissage de silhouette autour de 0,50 dans les 6 types et les 4
// familles du corpus Pokémon, sans exception.
//
// ORDRE DES CLAUSES = importance décroissante, volontairement. FLUX.1-schnell
// (provider Hugging Face) plafonne T5 à 256 tokens par défaut et tronque la
// FIN du prompt sans erreur ni avertissement ; Cloudflare applique
// prompt.slice(0, 2048), qui mange également la fin. Ce qui tombe doit donc
// être le moins critique : silhouette et palette avant rendu et fond.
//
// Les deux dernières clauses sont les filets anti-têtes-coupées documentés
// dans app/api/generate/CLAUDE.md — ne pas les retirer.
const STYLE_BASE = [
  'single creature, full body, three-quarter view, standing, facing the viewer',
  'bold readable silhouette filling the frame, no thin fragile appendages',
  'limited palette of two dominant colors plus one saturated accent',
  'one signature feature the creature carries',
  'thick uniform dark outline, flat cel shading with two shadow tones',
  'plain flat background contrasting with the creature, no scenery',
  'trading card creature art',
  'generous headroom above the head',
  'subject never touching the frame edges',
].join(', ');

// RG-18 : trois courbes distinctes, pas une progression unique du mignon vers
// l'imposant. Le corpus compte des lignes qui ne sont mignonnes à aucun stade
// (Racaillou, Onix, Voltorbe, Cacturne) et des lignes sans visage du tout
// (Stari, Terhal, Registeel) — cf. spec § 4.7.
const REGISTER_CLAUSES: Record<CreatureRegister, Record<ImageStage, string>> = {
  mignon: {
    base: 'oversized head larger than the torso, huge wide-set eyes placed low, glossy black eyes with a single highlight, open smiling mouth without teeth, short thick limbs, rounded compact body',
    nv1: 'head slightly smaller than the torso, narrower eyes with a visible iris, small fangs, longer limbs, alert posture',
    nv2: 'head much smaller than the body, powerful build, confident stance, still friendly expression',
  },
  brut: {
    base: 'coarse lumpy body, small narrowed eyes under a heavy brow, crooked frowning mouth, grimy uneven texture, squat build',
    nv1: 'bulkier and rougher, chipped scarred surfaces, bared teeth',
    nv2: 'massive and menacing, open jaw with bared fangs, spikes and jagged edges',
  },
  noble: {
    base: 'no facial expression, a single large central eye or glowing core instead of a face, faceted geometric body, strict bilateral symmetry, compact mass',
    nv1: 'more facets and segments, additional identical units, sharper geometry',
    nv2: 'monumental layered armored geometry, radiant core',
  },
};

// Les 4 mécanismes d'escalade du corpus (spec § 4.5) suivent la FAMILLE, pas le
// registre : les objets escaladent par multiplication de modules identiques
// (Magnéti vers Magnéton), pas par masse musculaire. Le 4e mécanisme observé,
// le lissage (Porygon vers Porygon2), n'est pas retenu — contre-exemple isolé.
const ESCALATION_CLAUSES: Record<CreatureFamily, string> = {
  'animal-reel': 'a new large appendage breaking the outline',
  'animal-fantastique': 'a new large appendage breaking the outline',
  'objet-mecanique': 'additional identical modules fused to the body',
  'mineral-elemental': 'hardened geometry, layered plates and spikes',
};

// Plafond vérifié par test sur les 36 combinaisons. 900 caractères laissent la
// place à creature_identity (~200) et au prompt de stade (~200) sous le plafond
// dur de 500 tokens (~2000 caractères) fixé par la spec § 6.6.
export const STYLE_SUFFIX_MAX_CHARS = 900;

export function buildStyleSuffix(ctx: StyleContext): string {
  const parts = [STYLE_BASE, REGISTER_CLAUSES[ctx.register][ctx.stage]];
  if (ctx.stage !== 'base') parts.push(ESCALATION_CLAUSES[ctx.family]);
  return `, ${parts.join(', ')}`;
}
```

Modifier `generateCardImage` (ligne 196) :

```ts
export async function generateCardImage(prompt: string, ctx: StyleContext): Promise<ImageGenResult> {
  if (isDisabled()) return { ok: false, error: "Génération d'images désactivée (IMAGE_GEN_DISABLE)" };

  const styledPrompt = `${prompt}${buildStyleSuffix(ctx)}`;
```

Le reste du corps de la fonction (boucle de cascade, retry, `normalizeToCardArt`) est inchangé.

- [ ] **Step 4: Propager la signature dans `lib/image-storage.ts`**

Remplacer la déclaration locale du type par une ré-exportation, pour que `lib/actions.ts:7` continue de compiler sans modification :

```ts
import { generateCardImage, type ImageStage } from '@/lib/image-gen';
import type { CreatureFamily, CreatureRegister } from '@/lib/creature-design';

export type { ImageStage };
```

Étendre `generateAndStoreCardImages` :

```ts
export async function generateAndStoreCardImages(
  supabase: SupabaseClient,
  cardId: string,
  prompts: { base: string; nv1?: string | null; nv2?: string | null },
  design: { family: CreatureFamily; register: CreatureRegister }
): Promise<ImageUrlUpdates> {
```

et l'appel interne :

```ts
      const result = await generateCardImage(prompt, {
        stage,
        family: design.family,
        register: design.register,
      });
```

- [ ] **Step 5: Résoudre le design dans `lib/card-creation.ts` et journaliser**

En tête de `createCardRecord`, juste après la signature et avant l'appel LLM :

```ts
  // Issue #142 : les deux axes de design sont tirés en code (jamais par le
  // LLM, cf. lib/creature-design.ts) ou forcés par l'utilisateur au Labo.
  const design = resolveCreatureDesign({
    title,
    element,
    familyOverride: opts.creatureFamily ?? null,
    registerOverride: opts.creatureRegister ?? null,
  });
  console.log(
    `[card-creation] design créature — élément=${element} famille=${design.family}` +
      `${opts.creatureFamily ? ' (forcée)' : ''} registre=${design.register}` +
      `${opts.creatureRegister ? ' (forcé)' : ''}`
  );
```

Ajouter l'import :

```ts
import { resolveCreatureDesign } from '@/lib/creature-design';
```

Puis passer le design au bloc `after()` :

```ts
      const imageUpdates = await generateAndStoreCardImages(
        supabase,
        card.id,
        {
          base: generated.card.image_prompt_base,
          nv1: generated.card.image_prompt_nv1 ?? null,
          nv2: generated.card.image_prompt_nv2 ?? null,
        },
        { family: design.family, register: design.register }
      );
```

Persister la surcharge dans l'insert de la carte, à la suite des autres `origin_*` :

```ts
      origin_creature_family: opts.creatureFamily ?? null,
      origin_creature_register: opts.creatureRegister ?? null,
```

- [ ] **Step 6: Résoudre le design dans `regenerateCardImage`**

Dans `lib/actions.ts`, le `select` de `regenerateCardImage` (ligne 195) ne lit que la colonne de prompt. Il doit aussi lire de quoi re-résoudre le design :

```ts
  const promptColumn = `image_prompt_${stage}` as const;
  const { data: cardRow, error: fetchError } = await supabase
    .from('cards')
    .select(`${promptColumn}, type, origin_title, origin_creature_family, origin_creature_register`)
    .eq('id', cardId)
    .single();

  if (fetchError || !cardRow) return { error: 'Carte introuvable' };
  const row = cardRow as Record<string, string | null>;
  const prompt = row[promptColumn];
  if (!prompt) return { error: 'Aucun prompt disponible pour ce stade' };

  // Le design est re-dérivable : le hash est une fonction pure de
  // (origin_title, type), et une surcharge éventuelle est persistée (#142).
  // Les cartes créées avant l'issue #133 n'ont pas d'origin_title — on retombe
  // alors sur le prompt stocké seul, avec un registre neutre plutôt que de
  // refuser le retry.
  const design = resolveCreatureDesign({
    title: row.origin_title ?? '',
    element: row.type as CardType,
    familyOverride: (row.origin_creature_family as CreatureFamily | null) ?? null,
    registerOverride: (row.origin_creature_register as CreatureRegister | null) ?? null,
  });

  const result = await generateCardImage(prompt, {
    stage,
    family: design.family,
    register: design.register,
  });
```

Ajouter les imports nécessaires :

```ts
import { generateCardImage } from '@/lib/image-gen';
import { resolveCreatureDesign, type CreatureFamily, type CreatureRegister } from '@/lib/creature-design';
import type { CardType } from '@/types';
```

Si `generateCardImage` était déjà importé depuis un autre chemin dans ce fichier, conserver l'import existant plutôt que d'en ajouter un second.

- [ ] **Step 7: Lancer la suite complète**

Run: `npm run test:run`
Expected: PASS. Les tests existants de `lib/image-gen.test.ts` qui appellent `generateCardImage(prompt)` doivent être mis à jour pour passer un contexte, par exemple `{ stage: 'base', register: 'mignon', family: 'animal-reel' }`. Le test de non-régression du crop (« sujet contrasté hors du centre géométrique ») reste valable tel quel, seul son appel change.

- [ ] **Step 8: Vérifier types et lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: aucune erreur

- [ ] **Step 9: Commit**

```bash
git add lib/image-gen.ts lib/image-gen.test.ts lib/image-storage.ts lib/card-creation.ts lib/actions.ts lib/actions.test.ts
git commit -m "feat: suffixe de style fonction du stade, du registre et de la famille"
```

---

### Task 4: `creature_identity` et restriction du LLM à la case résolue

**Files:**
- Modify: `lib/gemini.ts:145-165` (`isStageTripletConsistent` et `validateGeneratedCard`), `lib/gemini.ts:180-205` (`RESPONSE_SCHEMA`), `lib/gemini.ts:255-300` (`buildPrompt`), `lib/gemini.ts:302-320` (`generateCard`)
- Modify: `lib/card-creation.ts` (appel à `generateCard`)
- Test: `lib/gemini.test.ts`

**Interfaces:**
- Consumes: `CreatureDesign` (Task 1).
- Produces:
  - `GeneratedCard['card']` gagne `creature_identity: string`.
  - `buildPrompt(title, category, element, design: CreatureDesign, opts?)`
  - `generateCard(title, category, element, design: CreatureDesign, opts?, modelsOverride?)`

- [ ] **Step 1: Écrire les tests qui échouent**

Ajouter dans `lib/gemini.test.ts` :

```ts
import { CREATURE_ARCHETYPES, resolveCreatureDesign } from '@/lib/creature-design';

const DESIGN = resolveCreatureDesign({ title: 'Refaire le garage', element: 'EARTH' });

describe('creature_identity', () => {
  it('U-142-20 : est requise dans le schéma de réponse', () => {
    const cardSchema = RESPONSE_SCHEMA.properties.card as {
      required: string[];
      properties: Record<string, unknown>;
    };
    expect(cardSchema.required).toContain('creature_identity');
    expect(cardSchema.properties.creature_identity).toEqual({ type: 'string' });
  });

  it('U-142-21 : une réponse sans creature_identity est invalide', () => {
    const card = validCardFixture();
    delete (card.card as Record<string, unknown>).creature_identity;
    expect(validateGeneratedCard(card)).toBe(false);
  });

  it('U-142-22 : une creature_identity vide est invalide', () => {
    const card = validCardFixture();
    (card.card as Record<string, unknown>).creature_identity = '';
    expect(validateGeneratedCard(card)).toBe(false);
  });

  it('U-142-23 : creature_identity reste requise même sans stade nv1 ni nv2', () => {
    const card = validCardFixture();
    const c = card.card as Record<string, unknown>;
    delete c.name_nv1;
    delete c.lore_nv1;
    delete c.image_prompt_nv1;
    delete c.name_nv2;
    delete c.lore_nv2;
    delete c.image_prompt_nv2;
    expect(validateGeneratedCard(card)).toBe(true);
    delete c.creature_identity;
    expect(validateGeneratedCard(card)).toBe(false);
  });
});

describe('buildPrompt — charte de design', () => {
  it('U-142-24 : n’expose que les 3 archétypes de la case résolue', () => {
    const prompt = buildPrompt('Refaire le garage', 'Bricolage', 'EARTH', DESIGN);
    for (const archetype of DESIGN.archetypes) {
      expect(prompt).toContain(archetype);
    }
    const otherFamilies = (['animal-reel', 'animal-fantastique', 'objet-mecanique', 'mineral-elemental'] as const)
      .filter(f => f !== DESIGN.family);
    for (const family of otherFamilies) {
      for (const archetype of CREATURE_ARCHETYPES.EARTH[family]) {
        expect(prompt).not.toContain(archetype);
      }
    }
  });

  it('U-142-25 : demande creature_identity et interdit de la répéter par stade', () => {
    const prompt = buildPrompt('Refaire le garage', 'Bricolage', 'EARTH', DESIGN);
    expect(prompt).toContain('creature_identity');
    expect(prompt).toContain('UNE SEULE FOIS');
  });

  it('U-142-26 : ne demande plus aucune indication de rendu au LLM', () => {
    const prompt = buildPrompt('Refaire le garage', 'Bricolage', 'EARTH', DESIGN);
    expect(prompt).not.toMatch(/dynamic pose|vibrant|dramatic lighting/i);
  });

  it('U-142-27 : conserve les hints de forçage rareté/durée/commentaire (#20)', () => {
    const prompt = buildPrompt('Refaire le garage', 'Bricolage', 'EARTH', DESIGN, {
      rarity: 'UR',
      durationHours: 3,
      comment: 'prévoir un échafaudage',
    });
    expect(prompt).toContain('IMPOSE la rareté UR');
    expect(prompt).toContain('3 h');
    expect(prompt).toContain('échafaudage');
  });
});
```

`validCardFixture()` doit retourner une carte valide complète, `creature_identity` incluse. Si le fichier possède déjà une fabrique de fixture pour les tests de triplet (#92), l'étendre avec `creature_identity: 'stocky slate-grey creature with three amber plates on its back'` plutôt que d'en créer une seconde.

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run lib/gemini.test.ts -t "U-142-2"`
Expected: FAIL — `creature_identity` absent du schéma, `buildPrompt` attend 4 arguments

- [ ] **Step 3: Étendre le schéma et la validation**

Dans `lib/gemini.ts`, ajouter la propriété au schéma de la carte, juste avant `image_prompt_base` :

```ts
        creature_identity: { type: 'string' },
```

et l'ajouter au tableau `required` de la carte :

```ts
      required: ['rarity', 'hp', 'name_base', 'lore_base', 'attack_1_name', 'attack_1_dmg', 'creature_identity', 'image_prompt_base'],
```

Dans `validateGeneratedCard`, ajouter la vérification juste après le contrôle de `hp` :

```ts
  // Issue #142 : identité de créature obligatoire, hors triplet de stade —
  // elle est fusionnée en code dans les 3 colonnes de prompt à l'insert
  // (lib/card-creation.ts), donc son absence casse le fil conducteur.
  if (!isNonEmptyString(card.creature_identity)) return false;
```

Étendre le type `GeneratedCard` en tête de `lib/gemini.ts` :

```ts
export type GeneratedCard = {
  // `creature_identity` n'est PAS une colonne de `cards` — elle est fusionnée
  // dans image_prompt_base/_nv1/_nv2 puis retirée avant l'insert (Task 5),
  // exactement comme `quests[].steps` (cf. app/api/generate/CLAUDE.md). Elle
  // vit donc dans ce type d'échange, jamais dans le type `Card`.
  card: Omit<Card, 'id' | 'user_id' | 'status' | 'type'> & { creature_identity: string };
```

Le reste du type (`quests`, `materials`) est inchangé.

**Ne pas ajouter `creature_identity` au type `Card` de `types/index.ts`** : `Card` décrit une ligne de la table, et cette colonne n'existe pas. L'y ajouter ferait échouer l'insert à l'exécution, puisque `lib/card-creation.ts` fait `...generated.card` — Postgres rejetterait `column "creature_identity" does not exist`.

- [ ] **Step 4: Réécrire le bloc d'illustration de `buildPrompt`**

Remplacer la signature :

```ts
export function buildPrompt(
  title: string,
  category: string,
  element: CardType,
  design: CreatureDesign,
  opts?: GenerateOptions
): string {
```

Remplacer la résolution des archétypes (l'ancienne ligne `const archetypeList = ELEMENT_ARCHETYPES[element].join(', ')`) par :

```ts
  const elementLabel = ELEMENT_LABELS_FR[element];
  const archetypeList = design.archetypes.join(', ');
  const familyLabel = FAMILY_LABELS_FR[design.family];
  const registerLabel = REGISTER_LABELS_FR[design.register];
```

Supprimer la constante `ELEMENT_ARCHETYPES` (remplacée par `CREATURE_ARCHETYPES` dans `lib/creature-design.ts`) et ajouter les deux tables de libellés à côté de `ELEMENT_LABELS_FR` :

```ts
const FAMILY_LABELS_FR: Record<CreatureFamily, string> = {
  'animal-reel': 'animal réel',
  'animal-fantastique': 'animal fantastique',
  'objet-mecanique': 'objet ou machine animé',
  'mineral-elemental': 'minéral ou élémental',
};

const REGISTER_LABELS_FR: Record<CreatureRegister, string> = {
  mignon: 'attachant et néoténique',
  brut: 'grossier et jamais mignon',
  noble: 'impassible et géométrique',
};
```

Remplacer intégralement la puce « 3 prompts d'illustration progressifs » par :

```
- une IDENTITÉ de créature (creature_identity) et 3 prompts d'illustration progressifs (image_prompt_base, image_prompt_nv1, image_prompt_nv2), tous EN ANGLAIS, décrivant une CRÉATURE/MONSTRE — jamais une photo ni un rendu de l'objet ou du projet lui-même.
  - La créature est de type **${elementLabel}** et appartient à la famille imposée **${familyLabel}** : ces deux contraintes ne sont PAS négociables et ne t'appartiennent pas. Choisis UN seul archétype PARMI CETTE LISTE, celui qui colle le mieux au thème de "${title}"/"${category}" : ${archetypeList}. Ne choisis JAMAIS un archétype hors de cette liste.
  - Son traitement est **${registerLabel}** — le lore et les noms doivent être cohérents avec ce traitement.
  - creature_identity = UNE SEULE FOIS, une phrase courte en anglais nommant les traits INVARIANTS de la créature : forme générale du corps, marquages, deux couleurs dominantes plus un accent, et l'UNIQUE appendice signature qu'elle porte (par exemple une flamme au bout de la queue, une carapace, un joyau central). Ne la répète pas dans les image_prompt_* : le code s'en charge.
  - Chaque image_prompt_* = une phrase courte en anglais décrivant ce que ce stade AJOUTE à l'identité : taille, posture, ornements, intensité. N'y répète ni la palette, ni le style de rendu, ni le cadrage — tout cela est appliqué en code.
  - Applique EXACTEMENT la même règle d'omission par palier que name_nv1/name_nv2 ci-dessus à image_prompt_nv1/image_prompt_nv2.
```

- [ ] **Step 5: Propager la signature de `generateCard`**

```ts
export async function generateCard(
  title: string,
  category: string,
  element: CardType,
  design: CreatureDesign,
  opts?: GenerateOptions,
  modelsOverride?: string[]
): Promise<GeneratedCard> {
```

et dans `attempt` :

```ts
      contents: buildPrompt(title, category, element, design, opts),
```

Ajouter l'import :

```ts
import {
  type CreatureDesign,
  type CreatureFamily,
  type CreatureRegister,
} from '@/lib/creature-design';
```

Dans `lib/card-creation.ts`, l'appel devient :

```ts
    generated = await generateCard(title, category, element, design, opts, modelsOverride);
```

- [ ] **Step 6: Lancer les tests pour vérifier qu'ils passent**

Run: `npx vitest run lib/gemini.test.ts`
Expected: PASS. Les tests existants qui appellent `buildPrompt(title, category, element, opts)` doivent recevoir un design — utiliser `resolveCreatureDesign({ title, element })`. Les fixtures de carte valide de `validateGeneratedCard` doivent gagner `creature_identity`.

- [ ] **Step 7: Vérifier la suite complète, les types et le lint**

Run: `npm run test:run && npx tsc --noEmit && npm run lint`
Expected: aucune erreur

- [ ] **Step 8: Commit**

```bash
git add lib/gemini.ts lib/gemini.test.ts lib/card-creation.ts
git commit -m "feat: creature_identity requise et archétypes restreints à la case famille/élément"
```

---

### Task 5: Fusion de l'identité dans les trois colonnes de prompt

**Files:**
- Modify: `lib/card-creation.ts` (insert de la carte)
- Test: `lib/card-creation.test.ts` (créer si absent) ou `app/api/generate/route.test.ts`

**Interfaces:**
- Consumes: `GeneratedCard['card'].creature_identity` (Task 4), `design` (Task 3).
- Produces: `function fuseCreatureIdentity(identity: string, prompt: string | null | undefined): string | null` exportée depuis `lib/card-creation.ts`.

- [ ] **Step 1: Écrire les tests qui échouent**

```ts
import { describe, it, expect } from 'vitest';
import { fuseCreatureIdentity } from '@/lib/card-creation';

describe('fuseCreatureIdentity', () => {
  it('U-142-28 : préfixe le prompt de stade par l’identité', () => {
    expect(fuseCreatureIdentity('stocky slate-grey creature with amber plates', 'towering, cracked plates glowing'))
      .toBe('stocky slate-grey creature with amber plates, towering, cracked plates glowing');
  });

  it('U-142-29 : retourne null si le stade est absent (règle d’omission #89)', () => {
    expect(fuseCreatureIdentity('stocky slate-grey creature', null)).toBeNull();
    expect(fuseCreatureIdentity('stocky slate-grey creature', undefined)).toBeNull();
    expect(fuseCreatureIdentity('stocky slate-grey creature', '')).toBeNull();
  });

  it('U-142-30 : ne double jamais la ponctuation de jointure', () => {
    expect(fuseCreatureIdentity('a creature,', ', towering')).toBe('a creature, towering');
  });
});
```

Puis, dans le test d'intégration de la route (`app/api/generate/route.test.ts`), ajouter :

```ts
it('U-142-31 : insère les 3 colonnes de prompt préfixées par creature_identity', async () => {
  // Le mock de generateCard retourne une carte dont creature_identity vaut
  // 'stocky slate-grey creature' et image_prompt_base vaut 'small and round'.
  await POST(makeRequest({ title: 'Refaire le garage', category: 'Bricolage' }));

  const inserted = cardsInsertSpy.mock.calls[0][0] as Record<string, unknown>;
  expect(inserted.image_prompt_base).toBe('stocky slate-grey creature, small and round');
});

it("U-142-31b : ne passe jamais creature_identity à l'insert (colonne inexistante)", async () => {
  await POST(makeRequest({ title: 'Refaire le garage', category: 'Bricolage' }));

  const inserted = cardsInsertSpy.mock.calls[0][0] as Record<string, unknown>;
  expect(inserted).not.toHaveProperty('creature_identity');
});
```

Aligner `makeRequest`, `cardsInsertSpy` et le mock de `generateCard` sur les helpers déjà présents dans ce fichier — il mocke déjà `next/server` (`after: vi.fn()`) et expose `runDeferredAfterTask()`.

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run lib/card-creation.test.ts app/api/generate/route.test.ts -t "U-142-"`
Expected: FAIL — `fuseCreatureIdentity is not exported`

- [ ] **Step 3: Écrire l'implémentation**

Dans `lib/card-creation.ts` :

```ts
// Issue #142, RG-17 : l'identité est fusionnée EN CODE dans les 3 colonnes de
// prompt au moment de l'insert. C'est le cœur du fil conducteur d'évolution :
// avant, la cohérence entre stades reposait sur une consigne de prompt
// (« répète les traits distinctifs »), donc elle cassait. Une concaténation ne
// peut pas casser. Effet de bord voulu : regenerateCardImage relit une colonne
// déjà complète (lib/actions.ts), donc le retry manuel reste cohérent sans
// aucune colonne supplémentaire, et une carte déjà générée garde SON identité
// même si la charte est révisée plus tard.
export function fuseCreatureIdentity(
  identity: string,
  prompt: string | null | undefined
): string | null {
  if (!prompt) return null;
  const head = identity.trim().replace(/[,\s]+$/, '');
  const tail = prompt.trim().replace(/^[,\s]+/, '');
  return `${head}, ${tail}`;
}
```

Dans l'insert de la carte, extraire `creature_identity` du spread — **elle n'a pas de colonne** — et recalculer les trois colonnes de prompt :

```ts
  // `creature_identity` ne va JAMAIS en base : elle est fusionnée dans les 3
  // colonnes de prompt puis retirée du spread, exactement comme
  // `quests[].steps` (cf. app/api/generate/CLAUDE.md). La laisser passer
  // ferait échouer l'insert : column "creature_identity" does not exist.
  const { creature_identity: identity, ...cardColumns } = generated.card;
  const fusedPrompts = {
    image_prompt_base: fuseCreatureIdentity(identity, cardColumns.image_prompt_base) ?? cardColumns.image_prompt_base,
    image_prompt_nv1: fuseCreatureIdentity(identity, cardColumns.image_prompt_nv1),
    image_prompt_nv2: fuseCreatureIdentity(identity, cardColumns.image_prompt_nv2),
  };

  const { data: card, error: cardError } = await supabase
    .from('cards')
    .insert({
      ...cardColumns,
      ...fusedPrompts,
      type: element,
      // ... reste inchangé
```

`image_prompt_base` est garanti non vide par `validateGeneratedCard`, d'où le `??` défensif qui ne devrait jamais s'appliquer. Les stades absents restent `null`, conformément à la règle d'omission par palier (#89).

Le bloc `after()` doit consommer les prompts **fusionnés**, pas les prompts bruts :

```ts
      const imageUpdates = await generateAndStoreCardImages(
        supabase,
        card.id,
        {
          base: fusedPrompts.image_prompt_base,
          nv1: fusedPrompts.image_prompt_nv1,
          nv2: fusedPrompts.image_prompt_nv2,
        },
        { family: design.family, register: design.register }
      );
```

- [ ] **Step 4: Lancer les tests pour vérifier qu'ils passent**

Run: `npx vitest run lib/card-creation.test.ts app/api/generate/route.test.ts`
Expected: PASS

- [ ] **Step 5: Vérifier la suite complète, les types et le lint**

Run: `npm run test:run && npx tsc --noEmit && npm run lint`
Expected: aucune erreur

- [ ] **Step 6: Commit**

```bash
git add lib/card-creation.ts lib/card-creation.test.ts app/api/generate/route.test.ts
git commit -m "feat: fusionne creature_identity dans les 3 prompts de stade à l'insert"
```

---

### Task 6: Validation des deux nouveaux champs dans la route

**Files:**
- Modify: `app/api/generate/route.ts:16-57` (parsing et validation du corps)
- Test: `app/api/generate/route.test.ts`

**Interfaces:**
- Consumes: `isValidCreatureFamily`, `isValidCreatureRegister` (Task 1) ; `GenerateOptions.creatureFamily` / `.creatureRegister` (Task 2).
- Produces: la route accepte `creatureFamily` et `creatureRegister` dans le corps JSON et répond 400 sur valeur hors domaine.

- [ ] **Step 1: Écrire les tests qui échouent**

```ts
it('U-142-32 : 400 si creatureFamily est hors domaine, sans appeler le LLM', async () => {
  const res = await POST(makeRequest({
    title: 'Refaire le garage',
    category: 'Bricolage',
    creatureFamily: 'licorne',
  }));
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: 'Famille de créature invalide' });
  expect(generateCardMock).not.toHaveBeenCalled();
});

it('U-142-33 : 400 si creatureRegister est hors domaine, sans appeler le LLM', async () => {
  const res = await POST(makeRequest({
    title: 'Refaire le garage',
    category: 'Bricolage',
    creatureRegister: 'sinistre',
  }));
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: 'Registre de créature invalide' });
  expect(generateCardMock).not.toHaveBeenCalled();
});

it('U-142-34 : transmet les deux surcharges valides à createCardRecord', async () => {
  await POST(makeRequest({
    title: 'Refaire le garage',
    category: 'Bricolage',
    creatureFamily: 'objet-mecanique',
    creatureRegister: 'noble',
  }));
  expect(createCardRecordMock).toHaveBeenCalledWith(
    expect.anything(),
    expect.any(String),
    'Refaire le garage',
    'Bricolage',
    expect.any(String),
    expect.objectContaining({ creatureFamily: 'objet-mecanique', creatureRegister: 'noble' }),
    undefined
  );
});

it('U-142-35 : une chaîne vide vaut « laisser le tirage décider »', async () => {
  await POST(makeRequest({
    title: 'Refaire le garage',
    category: 'Bricolage',
    creatureFamily: '',
    creatureRegister: '',
  }));
  const opts = createCardRecordMock.mock.calls[0][5] as Record<string, unknown>;
  expect(opts.creatureFamily).toBeUndefined();
  expect(opts.creatureRegister).toBeUndefined();
});
```

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run app/api/generate/route.test.ts -t "U-142-3"`
Expected: FAIL — statut 201 au lieu de 400

- [ ] **Step 3: Écrire l'implémentation**

Étendre le type du corps :

```ts
  const body = await req.json() as {
    title?: string;
    category?: string;
    rarity?: unknown;
    durationHours?: unknown;
    comment?: unknown;
    creatureFamily?: unknown;
    creatureRegister?: unknown;
  };
```

Ajouter les deux gardes juste après le bloc `comment`, donc toujours **avant** l'appel LLM :

```ts
  // Issue #142 : surcharge des deux axes de design. Même contrat que la
  // rareté (#20) — valeur hors domaine rejetée ici pour ne pas gaspiller un
  // appel LLM, champ vide traité comme « laisser le tirage décider ».
  if (body.creatureFamily != null && body.creatureFamily !== '') {
    if (!isValidCreatureFamily(body.creatureFamily)) {
      return NextResponse.json({ error: 'Famille de créature invalide' }, { status: 400 });
    }
    opts.creatureFamily = body.creatureFamily;
  }

  if (body.creatureRegister != null && body.creatureRegister !== '') {
    if (!isValidCreatureRegister(body.creatureRegister)) {
      return NextResponse.json({ error: 'Registre de créature invalide' }, { status: 400 });
    }
    opts.creatureRegister = body.creatureRegister;
  }
```

Ajouter l'import :

```ts
import { isValidCreatureFamily, isValidCreatureRegister } from '@/lib/creature-design';
```

- [ ] **Step 4: Lancer les tests pour vérifier qu'ils passent**

Run: `npx vitest run app/api/generate/route.test.ts`
Expected: PASS

- [ ] **Step 5: Vérifier types et lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: aucune erreur

- [ ] **Step 6: Commit**

```bash
git add app/api/generate/route.ts app/api/generate/route.test.ts
git commit -m "feat: valide famille et registre de créature avant tout appel LLM"
```

---

### Task 7: Deux selects dans « Options avancées » du Labo

**Files:**
- Modify: `components/atelier/AtelierForm.tsx:28-46` (lecture du formulaire), `components/atelier/AtelierForm.tsx:127-180` (bloc `details`)
- Test: `components/atelier/AtelierForm.test.tsx`

**Interfaces:**
- Consumes: `CREATURE_FAMILIES`, `CREATURE_REGISTERS` (Task 1) ; contrat de la route (Task 6).
- Produces: le formulaire envoie `creatureFamily` et `creatureRegister` uniquement quand ils sont renseignés.

- [ ] **Step 1: Écrire les tests qui échouent**

```ts
it('U-142-36 : les deux selects existent avec « laisser le tirage décider » par défaut', () => {
  render(<AtelierForm categories={CATEGORIES_FIXTURE} />);
  const family = screen.getByLabelText(/famille de créature/i) as HTMLSelectElement;
  const register = screen.getByLabelText(/registre/i) as HTMLSelectElement;
  expect(family.value).toBe('');
  expect(register.value).toBe('');
  expect(family.querySelectorAll('option')).toHaveLength(5); // vide + 4 familles
  expect(register.querySelectorAll('option')).toHaveLength(4); // vide + 3 registres
});

it('U-142-37 : n’envoie pas les champs laissés vides', async () => {
  render(<AtelierForm categories={CATEGORIES_FIXTURE} />);
  await fillRequiredFields();
  await user.click(screen.getByRole('button', { name: /générer/i }));

  const payload = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
  expect(payload).not.toHaveProperty('creatureFamily');
  expect(payload).not.toHaveProperty('creatureRegister');
});

it('U-142-38 : envoie les deux champs quand ils sont renseignés', async () => {
  render(<AtelierForm categories={CATEGORIES_FIXTURE} />);
  await fillRequiredFields();
  await user.selectOptions(screen.getByLabelText(/famille de créature/i), 'objet-mecanique');
  await user.selectOptions(screen.getByLabelText(/registre/i), 'noble');
  await user.click(screen.getByRole('button', { name: /générer/i }));

  const payload = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
  expect(payload.creatureFamily).toBe('objet-mecanique');
  expect(payload.creatureRegister).toBe('noble');
});
```

Réutiliser les helpers déjà présents dans le fichier (`CATEGORIES_FIXTURE`, `fillRequiredFields`, `fetchMock`, `user`) plutôt que d'en redéfinir.

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run components/atelier/AtelierForm.test.tsx -t "U-142-3"`
Expected: FAIL — `Unable to find a label with the text of: /famille de créature/i`

- [ ] **Step 3: Écrire l'implémentation**

Ajouter les libellés en tête de `AtelierForm.tsx`, à côté de la constante `RARITIES` existante :

```tsx
const CREATURE_FAMILY_OPTIONS = [
  { value: 'animal-reel', label: 'Animal réel' },
  { value: 'animal-fantastique', label: 'Animal fantastique' },
  { value: 'objet-mecanique', label: 'Objet ou machine animé' },
  { value: 'mineral-elemental', label: 'Minéral ou élémental' },
] as const;

const CREATURE_REGISTER_OPTIONS = [
  { value: 'mignon', label: 'Attachant' },
  { value: 'brut', label: 'Grossier' },
  { value: 'noble', label: 'Impassible' },
] as const;
```

Étendre la lecture du formulaire :

```tsx
    const creatureFamily = (form.elements.namedItem('creatureFamily') as HTMLSelectElement).value;
    const creatureRegister = (form.elements.namedItem('creatureRegister') as HTMLSelectElement).value;
```

Étendre le type du payload et les affectations conditionnelles :

```tsx
      creatureFamily?: string;
      creatureRegister?: string;
```

```tsx
    if (creatureFamily) payload.creatureFamily = creatureFamily;
    if (creatureRegister) payload.creatureRegister = creatureRegister;
```

Ajouter les deux blocs dans le `details`, après le champ `comment`, en copiant exactement le motif de classes du select `rarity` :

```tsx
            <div className="flex flex-col gap-1.5">
              <label htmlFor="creatureFamily" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
                Famille de créature
              </label>
              <select
                id="creatureFamily"
                name="creatureFamily"
                defaultValue=""
                className="rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
              >
                <option value="">Laisser le tirage décider</option>
                {CREATURE_FAMILY_OPTIONS.map(f => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="creatureRegister" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
                Registre
              </label>
              <select
                id="creatureRegister"
                name="creatureRegister"
                defaultValue=""
                className="rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
              >
                <option value="">Laisser le tirage décider</option>
                {CREATURE_REGISTER_OPTIONS.map(r => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>
```

- [ ] **Step 4: Lancer les tests pour vérifier qu'ils passent**

Run: `npx vitest run components/atelier/AtelierForm.test.tsx`
Expected: PASS

- [ ] **Step 5: Vérifier la suite complète, les types et le lint**

Run: `npm run test:run && npx tsc --noEmit && npm run lint`
Expected: aucune erreur

- [ ] **Step 6: Commit**

```bash
git add components/atelier/AtelierForm.tsx components/atelier/AtelierForm.test.tsx
git commit -m "feat: selects famille et registre de créature dans les options avancées"
```

---

### Task 8: Documentation et règles métier

**Files:**
- Modify: `SPECS_FONCTIONNELLES.md` (règles métier, à la suite de RG-14)
- Modify: `CLAUDE.md` (résumé des règles métier critiques)
- Modify: `lib/CLAUDE.md` (remplace l'entrée `image_prompt_*` de l'issue #131)
- Modify: `app/api/generate/CLAUDE.md` (entrée sur la cascade images)
- Modify: `ADR.md` (prérequis de déploiement : migration à appliquer)

**Interfaces:**
- Consumes: tout ce qui précède.
- Produces: documentation à jour. `CLAUDE.md` est un critère de merge — cette tâche n'est pas optionnelle.

- [ ] **Step 1: Ajouter les règles métier dans `SPECS_FONCTIONNELLES.md`**

À la suite de RG-14 :

```markdown
- **RG-15** : La charte de design universelle des illustrations (silhouette, palette, vue, rendu, fond) est appliquée en code par `buildStyleSuffix` (`lib/image-gen.ts`), jamais déléguée au LLM.
- **RG-16** : La famille (`animal-reel` | `animal-fantastique` | `objet-mecanique` | `mineral-elemental`) et le registre (`mignon` | `brut` | `noble`) de la créature sont tirés en code par hash stable de `(titre du projet, élément)` (`resolveCreatureDesign`, `lib/creature-design.ts`), surchargeables par l'utilisateur via « Options avancées » du Labo et persistés dans `cards.origin_creature_family` / `origin_creature_register`. Le LLM choisit uniquement l'archétype parmi les 3 de la case résolue.
- **RG-17** : `creature_identity` est générée une seule fois par le LLM et fusionnée en code dans `image_prompt_base` / `_nv1` / `_nv2` à l'insert. Une carte conserve son identité pour toute sa vie, même si la charte est révisée.
- **RG-18** : Le curseur base → nv2 est relatif au registre : trois courbes distinctes, pas une progression unique du mignon vers l'imposant.
```

- [ ] **Step 2: Mettre à jour le résumé de `CLAUDE.md`**

Dans la section « Règles métier critiques (résumé) », ajouter à la suite de la ligne RG-10 à RG-14 :

```markdown
- **RG-15 à RG-18** : Charte de design des créatures (issue #142) — charte universelle en code, famille et registre tirés par hash et surchargeables, `creature_identity` fusionnée aux 3 prompts, curseur de stade relatif au registre.
```

- [ ] **Step 3: Remplacer l'entrée `image_prompt_*` de `lib/CLAUDE.md`**

Remplacer intégralement l'entrée « `image_prompt_*` = archétype de créature imposé par élément… (issue #131) » par :

```markdown
**`image_prompt_*` = deux axes tirés en code, jamais un choix libre du LLM (issues #131 puis #142)** — #131 avait imposé une liste plate de 5 archétypes par élément (`ELEMENT_ARCHETYPES`) pour corriger la dérive « 3 cartes sur 4 sont un insecte ». Insuffisant : le LLM s'est simplement rabattu sur le même archétype de la liste (le coléoptère), et rien ne pilotait la charte de design. Depuis #142, `ELEMENT_ARCHETYPES` a disparu au profit de `lib/creature-design.ts` : `CREATURE_ARCHETYPES` est indexée par `(CardType × CreatureFamily)` — 24 cases, 3 archétypes chacune — et `resolveCreatureDesign` tire **famille** et **registre** par hash FNV-1a de `(titre, élément)` avec deux sels distincts (donc axes non corrélés), ou les lit depuis la surcharge utilisateur. Le hash ne doit JAMAIS changer de valeur entre deux versions du code : une carte régénérée changerait de créature. Le registre ne touche pas la table d'archétypes, il ne pilote que `buildStyleSuffix` (`lib/image-gen.ts`) — l'indexer aussi par registre imposerait 216 entrées pour un gain nul. Le fil conducteur entre stades n'est plus une consigne de prompt (elle cassait) mais une **concaténation en code** : `creature_identity`, requise dans `RESPONSE_SCHEMA`, est fusionnée par `fuseCreatureIdentity` (`lib/card-creation.ts`) dans les 3 colonnes de prompt à l'insert — d'où l'absence de colonne dédiée et la cohérence gratuite de `regenerateCardImage`, qui relit une colonne déjà complète. Analyse complète : `docs/superpowers/specs/2026-08-21-charte-design-creatures-issue-142-design.md`.
```

- [ ] **Step 4: Compléter `app/api/generate/CLAUDE.md`**

Ajouter une entrée après celle sur la cascade images :

```markdown
**`generateCardImage(prompt, ctx)` — le suffixe de style dépend du stade, du registre et de la famille (issue #142)** — `STYLE_SUFFIX` n'est plus une constante : `buildStyleSuffix({ stage, register, family })` compose un socle invariant, une clause registre × stade (9 combinaisons, RG-18) et une clause d'escalade par famille (ajoutée à nv1/nv2 seulement). **L'ordre des clauses est volontaire, ne pas le réarranger** : `FLUX.1-schnell` (provider Hugging Face) plafonne T5 à 256 tokens par défaut et tronque la FIN du prompt sans erreur ni avertissement, et Cloudflare applique `prompt.slice(0, 2048)` qui mange également la fin — silhouette et palette passent donc avant rendu et fond. Le plafond de longueur est vérifié par test sur les 36 combinaisons (`STYLE_SUFFIX_MAX_CHARS`). Le type `ImageStage` vit désormais dans `lib/image-gen.ts` (module pur) et est ré-exporté par `lib/image-storage.ts` pour ne casser aucun importateur. Conséquence pour les cartes déjà en base : leur curseur de stade se corrige au prochain retry manuel sans backfill, puisque le suffixe est appliqué à la génération et jamais stocké — contrairement à `creature_identity`, elle, figée dans les colonnes de prompt.
```

- [ ] **Step 5: Ajouter le prérequis de déploiement dans `ADR.md`**

Dans la section des prérequis de déploiement :

```markdown
**Issue #142 (charte de design des créatures)** — appliquer la migration `20260821000000_creature_design_overrides.sql` (deux colonnes `origin_creature_*` nullables sur `cards`, avec contraintes `check`) **avant** le déploiement du code, sinon l'insert de carte échoue sur colonne inexistante. Additive et sans backfill : les cartes existantes gardent `null`, ce qui signifie « valeur tirée par hash », re-dérivable depuis `origin_title` et `type` — elle peut donc être appliquée en avance sans impact sur le code en place. Aucune colonne n'est ajoutée pour `creature_identity`, fusionnée dans les colonnes `image_prompt_*` existantes. Application : `npx supabase db push --linked` (le poste de dev n'a pas de stack locale — ni `supabase/config.toml`, ni Docker — donc pas de répétition possible en local ; le SQL est validé par le job `rls.yml`, qui monte une stack éphémère en CI).
```

- [ ] **Step 5b: Corriger une imprécision de `CLAUDE.md` relevée en cours de route**

L'entrée « CI-DB (RLS) = Supabase local éphémère » de `CLAUDE.md` situe le job `rls-db` dans `ci.yml`. Il est en réalité dans `.github/workflows/rls.yml`. Corriger le nom du fichier dans cette entrée et y ajouter le fait qu'il se déclenche sur les changements de `supabase/**`.

- [ ] **Step 6: Vérifier la cohérence documentaire**

Run: `grep -rn "ELEMENT_ARCHETYPES" --include=*.ts --include=*.tsx --include=*.md . | grep -v node_modules`
Expected: plus aucune occurrence hors du contexte historique de `lib/CLAUDE.md` et de la spec

- [ ] **Step 7: Commit**

```bash
git add SPECS_FONCTIONNELLES.md CLAUDE.md lib/CLAUDE.md app/api/generate/CLAUDE.md ADR.md
git commit -m "docs: RG-15 à RG-18 et pièges de la charte de design des créatures"
```

---

### Task 9: Planche de validation avant/après (bloquante)

Cette tâche ne produit pas de code. Elle produit le verdict humain qui conditionne le merge (spec § 8).

**Files:**
- Aucun fichier du dépôt. Sorties dans le répertoire de scratchpad, jamais committées.

**Interfaces:**
- Consumes: tout le code des tâches 1 à 7.
- Produces: 36 images et un verdict.

- [ ] **Step 0: Faire appliquer la migration par l'utilisateur — BLOQUANT**

Rappel de Task 2 Step 2 : il n'y a pas de stack locale, le CLI est lié au projet distant, et ce projet est partagé dev + production. Les tâches 3 à 8 s'en passaient (tests mockés) ; à partir d'ici, le code écrit réellement `origin_creature_family` / `origin_creature_register`, donc les colonnes doivent exister.

Ne pousse pas la migration toi-même. Présente à l'utilisateur la sortie de `npx supabase db push --dry-run --linked` et laisse-le l'appliquer, au choix :

- `npx supabase db push --linked` depuis son terminal (dans Claude Code, préfixer par `!` pour que la sortie arrive dans la conversation) ;
- ou l'éditeur SQL du tableau de bord Supabase, en collant le contenu du fichier de migration.

La migration est additive et sans backfill (deux colonnes nullables plus deux contraintes `check`), donc sans effet sur les cartes existantes ni sur le code déjà en production — les colonnes restent simplement inutilisées jusqu'au déploiement. C'est ce qui permet de l'appliquer avant le merge sans rien casser.

Attendre la confirmation explicite que la migration est passée avant d'aller plus loin.

- [ ] **Step 1: Choisir les 6 titres après avoir fait tourner le tirage**

Écrire un script jetable qui appelle `resolveCreatureDesign` sur une liste de titres de projet réalistes, un par élément, et retenir 6 titres couvrant **6 couples (famille, registre) distincts**. Un tirage malchanceux donnerait sinon six fois « animal réel / mignon » et la planche ne prouverait rien.

- [ ] **Step 2: Générer les 18 images « après »**

Pour chacun des 6 titres et chacun des 3 stades, composer le prompt exactement comme le fait le code — `creature_identity` fusionnée, puis `buildStyleSuffix` — et appeler `generateCardImage`. Forcer un seul provider :

```bash
IMAGE_PROVIDER=cloudflare npx vitest run lib/image-gen.live.test.ts
```

Adapter le test live pour boucler sur les 18 combinaisons et écrire les fichiers dans le scratchpad.

- [ ] **Step 3: Générer les 18 images « avant »**

Rejouer les mêmes 6 titres avec le prompt d'avant l'issue #142 — ancien `STYLE_SUFFIX` de 367 caractères et archétypes de `ELEMENT_ARCHETYPES` — récupérable via `git show a16fc95:lib/image-gen.ts` et `git show a16fc95:lib/gemini.ts`.

- [ ] **Step 4: Monter la planche de comparaison**

Assembler les 36 images en planches avant/après appariées, plus une planche de lisibilité où chaque image est réduite à 220 × 154 px — la taille réelle d'`artZone`.

- [ ] **Step 5: Contrôle secondaire par les métriques**

Mesurer sur les 18 images « après » les mêmes métriques que la spec § 3 (couleurs dominantes ≥ 5 %, remplissage de silhouette, saturation) et comparer aux valeurs cibles du corpus : 5 couleurs, remplissage 0,47 à 0,55, saturation autour de 0,30. Un écart franc est un signal, pas un verdict.

- [ ] **Step 6: Obtenir le verdict humain — BLOQUANT**

Présenter les planches. Ne pas ouvrir de PR, ne pas merger, avant accord explicite. Si le verdict est négatif, itérer sur les clauses de `buildStyleSuffix` (Task 3) et rejouer les étapes 2 à 5 — sans toucher aux tâches 1, 2, 4, 5, 6, 7 dont les tests restent valides.

- [ ] **Step 7: Ouvrir la PR après accord**

```bash
git push -u origin feat/charte-design-creatures
gh pr create --title "feat: charte de design des créatures (issue #142)" --body "Ferme #142. Analyse et décisions : docs/superpowers/specs/2026-08-21-charte-design-creatures-issue-142-design.md"
```

Jamais de merge avant CI verte.

---

## Récapitulatif des identifiants de test

| Plage | Portée |
|---|---|
| U-142-01 à U-142-12 | `lib/creature-design.test.ts` — table, gardes, déterminisme, distribution |
| U-142-13 | `lib/actions.test.ts` — parité de `regenerateCard` |
| U-142-14 à U-142-19 | `lib/image-gen.test.ts` — `buildStyleSuffix`, 36 combinaisons, plafond |
| U-142-20 à U-142-27 | `lib/gemini.test.ts` — schéma, validation, `buildPrompt` |
| U-142-28 à U-142-31 | `lib/card-creation.test.ts` et route — fusion de l'identité |
| U-142-32 à U-142-35 | `app/api/generate/route.test.ts` — validation des surcharges |
| U-142-36 à U-142-38 | `components/atelier/AtelierForm.test.tsx` — les deux selects |
