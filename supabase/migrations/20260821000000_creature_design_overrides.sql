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
