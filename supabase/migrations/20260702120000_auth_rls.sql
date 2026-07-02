-- supabase/migrations/20260702120000_auth_rls.sql
-- RG-08 : isolation par utilisateur. DESTRUCTIF : purge des données de test (user_id NULL).

-- 1. PURGE (cascade supprime quests + materials via FK on delete cascade)
delete from public.cards;

-- 2. user_id : obligatoire, par défaut = utilisateur courant, référence auth.users
alter table public.cards
  add constraint cards_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

alter table public.cards
  alter column user_id set default auth.uid(),
  alter column user_id set not null;

-- 3. Activer RLS
alter table public.cards     enable row level security;
alter table public.quests    enable row level security;
alter table public.materials enable row level security;

-- 4. Policies cards : l'utilisateur ne voit/écrit que ses cartes
create policy "cards_owner_all" on public.cards
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 5. Policies quests : scoping via la carte parente
create policy "quests_owner_all" on public.quests
  for all
  using (
    exists (
      select 1 from public.cards c
      where c.id = quests.card_id and c.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.cards c
      where c.id = quests.card_id and c.user_id = auth.uid()
    )
  );

-- 6. Policies materials : scoping via la carte parente
create policy "materials_owner_all" on public.materials
  for all
  using (
    exists (
      select 1 from public.cards c
      where c.id = materials.card_id and c.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.cards c
      where c.id = materials.card_id and c.user_id = auth.uid()
    )
  );
