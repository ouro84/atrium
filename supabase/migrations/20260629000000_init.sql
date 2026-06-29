-- supabase/migrations/20260629000000_init.sql

create extension if not exists "uuid-ossp";

create table public.cards (
  id           uuid        primary key default uuid_generate_v4(),
  user_id      uuid,
  status       text        not null check (status in ('HAND', 'DECK', 'ARCHIVED')),
  type         text        not null check (type in ('METAL', 'EARTH', 'PLANT', 'FIRE', 'WATER', 'LIGHTNING')),
  rarity       text        not null check (rarity in ('SR', 'SSR', 'UR', 'LR')),
  hp           integer     not null check (hp > 0),
  image_prompt text,
  name_base    text        not null,
  lore_base    text        not null,
  name_nv1     text,
  lore_nv1     text,
  name_nv2     text,
  lore_nv2     text,
  attack_1_name text       not null,
  attack_1_dmg  integer    not null,
  attack_2_name text,
  attack_2_dmg  integer,
  created_at   timestamptz not null default now()
);

create table public.quests (
  id                  uuid    primary key default uuid_generate_v4(),
  card_id             uuid    not null references public.cards(id) on delete cascade,
  title               text    not null,
  instruction_details text    not null,
  sequence_order      integer not null,
  is_completed        boolean not null default false
);

create table public.materials (
  id          uuid    primary key default uuid_generate_v4(),
  card_id     uuid    not null references public.cards(id) on delete cascade,
  name        text    not null,
  quantity    text    not null,
  is_acquired boolean not null default false
);
