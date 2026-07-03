-- supabase/migrations/20260703000000_quest_steps.sql
-- RG-07 : sous-étapes cochables par quête (issue #23).

create table public.quest_steps (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests(id) on delete cascade,
  sequence_order integer not null,
  label text not null,
  is_completed boolean not null default false
);

alter table public.quest_steps enable row level security;

create policy "quest_steps_owner_all" on public.quest_steps
  for all
  using (
    exists (
      select 1 from public.quests q
      join public.cards c on c.id = q.card_id
      where q.id = quest_steps.quest_id and c.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.quests q
      join public.cards c on c.id = q.card_id
      where q.id = quest_steps.quest_id and c.user_id = auth.uid()
    )
  );
