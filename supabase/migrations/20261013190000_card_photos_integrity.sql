-- supabase/migrations/20261013190000_card_photos_integrity.sql
-- RG-23 / ADR-10 (issue #161), correctif d'intégrité de card_photos.
-- La migration 20261013180000 est déjà appliquée : on corrige ici, jamais là-bas.

-- Sans ce trigger, la policy « card_photos_owner_all » laissait le propriétaire
-- faire `update card_photos set card_id = <autre carte à lui>` : le trigger de
-- quota ne se déclenche qu'à l'insert, donc une carte pouvait dépasser 12
-- photos. Seuls caption, width et height restent modifiables. Un trigger plutôt
-- qu'un revoke/grant par colonne : la CI (rls.yml) ré-accorde ALL sur les
-- tables public après les migrations, un revoke y serait invisible.
create or replace function public.forbid_card_photos_relink()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.card_id is distinct from old.card_id
     or new.user_id is distinct from old.user_id
     or new.storage_path is distinct from old.storage_path then
    raise exception 'card_photos_immutable_columns' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger card_photos_immutable_columns
  before update on public.card_photos
  for each row execute function public.forbid_card_photos_relink();

-- Le chemin Storage doit être {user_id}/{card_id}/… : c'est le dossier que les
-- policies du bucket card-journal et la purge à la suppression de la carte
-- supposent. Sans ce check, une ligne pouvait pointer vers un objet hors de
-- ce dossier (table vide en prod au moment de cette migration).
alter table public.card_photos
  add constraint card_photos_storage_path_in_card_folder
  check (storage_path like user_id::text || '/' || card_id::text || '/%');
