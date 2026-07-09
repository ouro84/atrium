-- supabase/migrations/20260708130000_card_images.sql
-- Génération auto de 3 illustrations par carte (base/nv1/nv2) — issue #25.
-- Remplace l'unique `image_prompt` (jamais exploité) par 3 prompts progressifs
-- (même précédent que name_nv1/nv2, lore_nv1/nv2 : le LLM omet nv1/nv2 si
-- < 4 quêtes) + 3 URLs d'image, renseignées en best-effort après génération
-- (cf. app/api/generate/route.ts — un échec image ne bloque jamais la carte).
-- Pas de variante "shiny" : Shiny est un habillage CSS de rareté (getShineTier),
-- indépendant du stade, pas une 4e illustration (cf. CLAUDE.md, issue #53).

alter table public.cards drop column if exists image_prompt;

alter table public.cards
  add column image_prompt_base text not null default '',
  add column image_prompt_nv1  text,
  add column image_prompt_nv2  text,
  add column image_url_base    text,
  add column image_url_nv1     text,
  add column image_url_nv2     text;

-- Le défaut '' ne sert qu'au backfill des lignes déjà présentes en base au
-- moment de la migration. Toute nouvelle carte DOIT fournir une valeur
-- explicite (image_prompt_base est `required` dans RESPONSE_SCHEMA).
alter table public.cards alter column image_prompt_base drop default;

-- Bucket PUBLIC : illustrations non sensibles (projet perso). Un bucket privé
-- imposerait une URL signée régénérée à chaque rendu de CardBase — complexité
-- non justifiée ici.
insert into storage.buckets (id, name, public)
values ('card-art', 'card-art', true)
on conflict (id) do nothing;

-- Lecture publique. Note : pour un bucket public, l'URL publique Supabase
-- Storage (/object/public/...) contourne de toute façon la RLS ; cette policy
-- couvre surtout les accès SDK authentifiés (list/download).
create policy "card_art_public_read" on storage.objects
  for select
  using (bucket_id = 'card-art');

-- Écriture réservée au propriétaire de la carte. Chemin de fichier :
-- {card_id}/{stage}.{ext} → storage.foldername(name)[1] = card_id.
create policy "card_art_owner_insert" on storage.objects
  for insert
  with check (
    bucket_id = 'card-art'
    and exists (
      select 1 from public.cards c
      where c.id = (storage.foldername(name))[1]::uuid and c.user_id = auth.uid()
    )
  );

create policy "card_art_owner_update" on storage.objects
  for update
  using (
    bucket_id = 'card-art'
    and exists (
      select 1 from public.cards c
      where c.id = (storage.foldername(name))[1]::uuid and c.user_id = auth.uid()
    )
  )
  with check (
    bucket_id = 'card-art'
    and exists (
      select 1 from public.cards c
      where c.id = (storage.foldername(name))[1]::uuid and c.user_id = auth.uid()
    )
  );

create policy "card_art_owner_delete" on storage.objects
  for delete
  using (
    bucket_id = 'card-art'
    and exists (
      select 1 from public.cards c
      where c.id = (storage.foldername(name))[1]::uuid and c.user_id = auth.uid()
    )
  );
