-- supabase/migrations/20261013120000_cards_last_activity_at.sql
-- RG-22 (issue #158, avant F #160) : date de dernière activité d'une carte.
-- Les cartes existantes reçoivent now() : départ propre, aucune carte
-- assoupie le jour de la mise en prod (docs/features/cartes-assoupies.md).
alter table public.cards
  add column last_activity_at timestamptz not null default now();
