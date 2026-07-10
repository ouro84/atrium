-- supabase/migrations/20260709000000_categories_per_user.sql
-- Catégories per-user (issue #88) : le référentiel global de l'issue #35
-- devient scopé par utilisateur, avec seed automatique à l'inscription.
-- Voir docs/superpowers/specs/2026-07-09-profil-categories-per-user-design.md.

-- 1. Colonne user_id, nullable dans un premier temps (backfill ci-dessous)
alter table public.categories
  add column user_id uuid references auth.users(id) on delete cascade;

-- 1b. L'ancienne contrainte d'unicité globale sur `name` doit tomber AVANT le
--     backfill : dès qu'il existe 2+ utilisateurs déjà inscrits, le cross join
--     ci-dessous insère plusieurs fois le même nom de catégorie (une copie par
--     utilisateur) et violerait sinon cette contrainte globale.
alter table public.categories drop constraint categories_name_key;

-- 2. Backfill : chaque utilisateur existant reçoit sa propre copie
--    des catégories globales actuelles (cross join volontaire).
insert into public.categories (name, element, is_active, user_id)
select c.name, c.element, c.is_active, u.id
from public.categories c
cross join auth.users u
where c.user_id is null;

-- 3. Purge des lignes globales pré-migration (user_id encore null)
delete from public.categories where user_id is null;

-- 4. user_id devient obligatoire
alter table public.categories alter column user_id set not null;

-- 5. Unicité du nom par utilisateur, plus globale
alter table public.categories add constraint categories_user_id_name_key unique (user_id, name);

-- 6. RLS : scope propriétaire, remplace la policy globale de l'issue #35
drop policy "categories_authenticated_all" on public.categories;

create policy "categories_owner_all" on public.categories
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 7. Seed automatique à l'inscription — même liste que la migration #35
create function public.handle_new_user_categories()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.categories (name, element, user_id) values
    ('Bricolage',    'EARTH',     new.id),
    ('Tech',         'LIGHTNING', new.id),
    ('Jardinage',    'PLANT',     new.id),
    ('Cuisine',      'FIRE',      new.id),
    ('Électronique', 'LIGHTNING', new.id),
    ('Menuiserie',   'EARTH',     new.id),
    ('Peinture',     'WATER',     new.id),
    ('Plomberie',    'WATER',     new.id),
    ('Électricité',  'LIGHTNING', new.id),
    ('Autre',        'METAL',     new.id);
  return new;
end;
$$;

create trigger on_auth_user_created_categories
  after insert on auth.users
  for each row execute function public.handle_new_user_categories();
