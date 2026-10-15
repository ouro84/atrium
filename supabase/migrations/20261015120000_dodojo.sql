-- supabase/migrations/20261015120000_dodojo.sql
-- RG-25 / RG-26 / ADR-09 (issue #151) : intégration Dodojo.
-- Une connexion OAuth par utilisateur, tokens chiffrés AES-GCM côté
-- applicatif (lib/crypto.ts) : la base seule ne suffit pas à agir dans Dodojo.
-- Les colonnes de quests/quest_steps servent à l'envoi (PR b) et à la synchro
-- retour (PR c) ; ajoutées ici pour un seul db push.

create table public.dodojo_connections (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  client_id text not null,
  access_token_enc text not null,
  refresh_token_enc text not null,
  expires_at timestamptz not null,
  status text not null default 'connected' check (status in ('connected', 'reconnect')),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.dodojo_connections enable row level security;

create policy "dodojo_connections_owner_all" on public.dodojo_connections
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

alter table public.quests
  add column dodojo_task_id text,
  add column dodojo_sent_at timestamptz,
  add column synced_from_dodojo_at timestamptz;

alter table public.quest_steps
  add column dodojo_task_id text,
  add column dodojo_sent_at timestamptz,
  add column synced_from_dodojo_at timestamptz;
