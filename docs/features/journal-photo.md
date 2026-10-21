# Feature D — Journal photo par carte

> Cycle de refonte, issue [#149](https://github.com/ouro84/atrium/issues/149). Règle : **RG-23** (`SPECS_FONCTIONNELLES.md`). Décision d'architecture : **ADR-10** (`ADR.md`).
> Ordre d'exécution : après F.

## Problème résolu

Un projet manuel (bricolage, jardinage) laisse peu de traces : une fois terminé, la carte du Panthéon raconte la créature, pas le projet réel. Le journal garde les photos d'avancement, consultables pendant le projet et après son archivage.

## Parcours utilisateur

1. L'inspecteur a une seconde tablist sous la carte : **« Quêtes · Journal (n) »**. L'onglet Quêtes est ouvert par défaut ; le matériel reste sous Quêtes. Même structure au Panthéon (quêtes en lecture seule).
2. Onglet Journal :
   - grille de vignettes sur 3 colonnes, **ordre chronologique** (la plus ancienne en premier) ; à l'ouverture, la grille défile jusqu'à la dernière photo ;
   - bouton **« Ajouter des photos »** : `<input type="file" accept="image/*" multiple>` sans attribut `capture` (sur mobile, le système propose appareil photo ou galerie) ;
   - journal vide : « Aucune photo. Garde une trace de l'avancement. » + bouton d'ajout.
3. Ajout : chaque photo est compressée côté client (WebP, 1600 px max sur le grand côté), puis envoyée, un fichier à la fois, avec une progression par vignette qui indique l'étape en cours (compression, envoi, enregistrement). La légende se saisit après l'envoi.
4. Un tap sur une vignette ouvre une **visionneuse plein écran** : swipe et flèches entre les photos, Escape pour fermer, date d'ajout (« Ajoutée le … » : la compression efface les métadonnées EXIF, la date de prise de vue n'est pas conservée), **légende éditable**, 🗑 avec confirmation.

## Règles métier

### RG-23 — Journal photo

- **Statut :** ajout, modification de légende et suppression autorisés en `HAND` **et** en `ARCHIVED` (exception explicite à la lecture seule du Panthéon, RG-06), **jamais en `DECK`** (RG-03). Vérifié côté serveur. En `DECK`, le journal se consulte depuis la fiche de la Réserve (lecture non gardée par statut, `listCardPhotos`), sans ajout, légende ni suppression (#192).
- **Quota :** **12 photos max par carte**, vérifié côté serveur. Une sélection qui dépasse le quota restant est tronquée : « 12 photos max — {n} ignorées ».
- **Format :** compression côté client en WebP, 1600 px max (grand côté), repli JPEG si le navigateur n'encode pas le WebP. Une image que le navigateur ne sait pas décoder (ex. HEIC sur Chrome desktop) est rejetée avant l'envoi.
- **Légende :** optionnelle, ≤ 280 caractères, éditable après coup.
- **Stockage :** bucket Supabase **privé**, lecture par **URL signées** à durée courte, RLS par propriétaire (ADR-10).
- **Suppression de la carte :** supprime ses photos. La purge du bucket est **explicite** (une cascade SQL ne supprime pas les objets Storage) : objets d'abord, puis ligne `cards`. Un échec de purge annule la suppression avec une erreur.
- **Régénération de la carte :** conserve le journal (la régénération garde l'id de la carte, voir #156).
- **Activité :** un ajout de photo met à jour `last_activity_at` (RG-22).

## Textes

| Cas | Texte |
|---|---|
| Supprimer une photo | **Supprimer la photo ?** — Elle sera définitivement effacée. · Supprimer · Annuler |
| Échec d'envoi | Vignette « Échec » avec « Réessayer » et « Retirer » ; toast « {n} photo(s) non envoyée(s). » |
| Refus définitif (quota, carte gelée) | Vignette « Refusée » avec « Retirer » ; la raison du serveur dans le toast |
| Format illisible | « Format non pris en charge — utilise JPEG, PNG ou WebP. » |
| Quota dépassé | « 12 photos max — {n} ignorées » |
| Journal vide | « Aucune photo. Garde une trace de l'avancement. » |
| Carte en Réserve (refus serveur) | Cette carte est en Réserve : son journal est gelé. |
| Suppression d'une carte (Réserve, Panthéon), ajout au corps | « …ainsi que ses {n} photos du journal. » |

## Impact sur le modèle de données

- Table **`card_photos`** :
  - `id uuid pk default gen_random_uuid()`
  - `card_id uuid not null references cards(id) on delete cascade`
  - `user_id uuid not null default auth.uid() references auth.users(id)`
  - `storage_path text not null unique` — `{user_id}/{card_id}/{id}.webp` (ou `.jpg`) ; check `card_photos_storage_path_in_card_folder` : le chemin doit commencer par `{user_id}/{card_id}/`
  - `caption text check (char_length(caption) <= 280)`
  - `width integer`, `height integer`
  - `created_at timestamptz not null default now()`
  - RLS propriétaire `for all` : `using (user_id = auth.uid())`, `with check` identique **et** la carte visée appartient à l'utilisateur (sinon B pourrait rattacher une ligne à la carte de A).
  - Trigger `card_photos_quota` (avant insert) : 12 photos max par carte, verrou consultatif par carte, erreur `card_photos_quota_exceeded`.
  - Trigger `card_photos_immutable_columns` (avant update) : `card_id`, `user_id` et `storage_path` sont immuables (sinon déplacer une photo contournerait le quota) ; seuls `caption`, `width`, `height` sont modifiables.
  - Deux migrations, déjà appliquées en prod (2026-10-13/14) : `20261013180000_card_journal.sql` (table, quota, bucket, policies) et `20261013190000_card_photos_integrity.sql` (trigger d'immutabilité, check du chemin).
- Bucket **`card-journal`**, privé. Limite 2 Mo, types `image/webp` et `image/jpeg`. Policies `storage.objects` : lecture, écriture, mise à jour et suppression limitées au dossier `{auth.uid()}/…`.

## Critères d'acceptation

- [x] Onglets « Quêtes · Journal (n) » dans l'inspecteur, à l'Exposition et au Panthéon.
- [x] Ajout multiple avec compression WebP 1600 px et progression par photo ; rejet des formats illisibles.
- [x] Quota de 12 photos et statuts (`HAND`, `ARCHIVED` ; refus en `DECK`) vérifiés côté serveur.
- [x] Visionneuse : swipe, clavier, Escape, légende éditable, suppression confirmée.
- [x] Bucket privé : une URL non signée ou l'URL d'un autre utilisateur renvoie une erreur (test d'isolation RLS, job `rls-db`).
- [x] Supprimer une carte supprime ses objets Storage (test) ; un échec de purge bloque la suppression.
- [x] L'ajout d'une photo met à jour `last_activity_at`.
- [x] Trois états UI (loading, error, empty) dans l'onglet Journal.

## Hors périmètre

- Photo utilisée comme illustration de la carte.
- Partage public d'une photo ou du journal.
- Vidéo.
