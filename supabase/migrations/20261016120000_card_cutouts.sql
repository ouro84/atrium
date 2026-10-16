-- supabase/migrations/20261016120000_card_cutouts.sql
-- Issue #188 (RG-10) : URL du WebP détouré de la créature, par stade.
-- null = repli sur l'illustration brute (image_url_<stade>) dans sa fenêtre.
-- Toute réécriture de image_url_<stade> écrit aussi cutout_url_<stade>
-- (nouvelle URL ou null), pour qu'un ancien détourage ne survive jamais à une
-- illustration régénérée. Aucune policy : celles du bucket card-art ne
-- contrôlent que le 1er segment du chemin ({card_id}), donc
-- {card_id}/{stage}-cutout.webp passe.
alter table public.cards
  add column cutout_url_base text,
  add column cutout_url_nv1 text,
  add column cutout_url_nv2 text;
