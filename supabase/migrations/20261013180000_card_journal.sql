-- supabase/migrations/20261013180000_card_journal.sql
-- RG-23 / ADR-10 (issue #161) : journal photo par carte.
-- Fichiers dans le bucket PRIVÉ card-journal ({user_id}/{card_id}/{photo_id}.webp|.jpg),
-- lus par URL signées générées côté serveur. Métadonnées ici, RLS propriétaire.

create table public.card_photos (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id),
  storage_path text not null unique,
  caption text check (char_length(caption) <= 280),
  width integer check (width > 0),
  height integer check (height > 0),
  created_at timestamptz not null default now()
);

create index card_photos_card_id_created_at_idx on public.card_photos (card_id, created_at);

alter table public.card_photos enable row level security;

-- Comme cards, plus : la carte visée doit appartenir à l'utilisateur. Sans ce
-- exists, B pourrait rattacher une ligne à la carte de A en posant son user_id.
create policy "card_photos_owner_all" on public.card_photos
  for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.cards c where c.id = card_id and c.user_id = auth.uid())
  );

-- Quota RG-23 : 12 photos max par carte, garanti ici et pas seulement dans la
-- Server Action (deux envois concurrents passeraient un simple count). Le
-- verrou consultatif sérialise les inserts d'une même carte jusqu'au commit.
create or replace function public.enforce_card_photos_quota()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.card_id::text, 0));
  if (select count(*) from public.card_photos where card_id = new.card_id) >= 12 then
    raise exception 'card_photos_quota_exceeded' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger card_photos_quota
  before insert on public.card_photos
  for each row execute function public.enforce_card_photos_quota();

-- Bucket PRIVÉ (contrairement à card-art, ADR-08) : les photos peuvent montrer
-- l'intérieur d'un logement. 2 Mo max : une photo compressée (1600 px) pèse
-- 200 à 400 Ko. JPEG = repli des navigateurs qui n'encodent pas le WebP.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-journal', 'card-journal', false, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

-- Chaque utilisateur n'accède qu'à son dossier {auth.uid()}/…
create policy "card_journal_owner_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'card-journal' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "card_journal_owner_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'card-journal' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "card_journal_owner_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'card-journal' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'card-journal' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "card_journal_owner_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'card-journal' and (storage.foldername(name))[1] = (select auth.uid())::text);
