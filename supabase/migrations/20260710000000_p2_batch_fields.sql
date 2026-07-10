-- supabase/migrations/20260710000000_p2_batch_fields.sql
-- Batch P2 (issues #105-#109) : category/archived_at/origin_* — snapshots
-- texte pris à la création, jamais des FK (voir CLAUDE.md). Tout nullable :
-- aucun backfill possible sur les cartes déjà en base (donnée jamais captée
-- avant cette migration).

alter table public.cards
  add column category               text,
  add column archived_at            timestamptz,
  add column origin_title           text,
  add column origin_rarity_override text check (origin_rarity_override in ('SR', 'SSR', 'UR', 'LR')),
  add column origin_duration_hours  numeric,
  add column origin_comment         text;
