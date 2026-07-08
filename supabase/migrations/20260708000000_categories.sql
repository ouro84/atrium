-- supabase/migrations/20260708000000_categories.sql
-- Référentiel des catégories de projet + mapping figé vers un élément
-- (issue #35, P4). Global, pas de scope par utilisateur : voir spec
-- docs/superpowers/specs/2026-07-08-referentiels-categories-design.md.

create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  element    text not null check (element in ('METAL', 'EARTH', 'PLANT', 'FIRE', 'WATER', 'LIGHTNING')),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.categories enable row level security;

create policy "categories_authenticated_all" on public.categories
  for all
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

insert into public.categories (name, element) values
  ('Bricolage',    'EARTH'),
  ('Tech',         'LIGHTNING'),
  ('Jardinage',    'PLANT'),
  ('Cuisine',      'FIRE'),
  ('Électronique', 'LIGHTNING'),
  ('Menuiserie',   'EARTH'),
  ('Peinture',     'WATER'),
  ('Plomberie',    'WATER'),
  ('Électricité',  'LIGHTNING'),
  ('Autre',        'METAL');
