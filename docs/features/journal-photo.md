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
3. Ajout : chaque photo est compressée côté client (WebP, 1600 px max sur le grand côté), puis envoyée avec une progression par vignette. La légende se saisit après l'envoi.
4. Un tap sur une vignette ouvre une **visionneuse plein écran** : swipe et flèches entre les photos, Escape pour fermer, date de prise, **légende éditable**, 🗑 avec confirmation.

## Règles métier

### RG-23 — Journal photo

- **Statut :** ajout, modification de légende et suppression autorisés en `HAND` **et** en `ARCHIVED` (exception explicite à la lecture seule du Panthéon, RG-06), **jamais en `DECK`** (RG-03). Vérifié côté serveur.
- **Quota :** **12 photos max par carte**, vérifié côté serveur. Une sélection qui dépasse le quota restant est tronquée : « 12 photos max — {n} ignorées ».
- **Format :** compression côté client en WebP, 1600 px max (grand côté). Une image que le navigateur ne sait pas décoder (ex. HEIC sur Chrome desktop) est rejetée avant l'envoi.
- **Légende :** optionnelle, ≤ 280 caractères, éditable après coup.
- **Stockage :** bucket Supabase **privé**, lecture par **URL signées** à durée courte, RLS par propriétaire (ADR-10).
- **Suppression de la carte :** supprime ses photos. La purge du bucket est **explicite** (une cascade SQL ne supprime pas les objets Storage) : objets d'abord, puis ligne `cards`. Un échec de purge annule la suppression avec une erreur.
- **Régénération de la carte :** conserve le journal (la régénération garde l'id de la carte, voir #156).
- **Activité :** un ajout de photo met à jour `last_activity_at` (RG-22).

## Textes

| Cas | Texte |
|---|---|
| Supprimer une photo | **Supprimer la photo ?** — Elle sera définitivement effacée. · Supprimer · Annuler |
| Échec d'envoi | Vignette en erreur avec « Réessayer » ; toast « {n} photo(s) non envoyée(s). » |
| Format illisible | « Format non pris en charge — utilise JPEG, PNG ou WebP. » |
| Quota dépassé | « 12 photos max — {n} ignorées » |
| Journal vide | « Aucune photo. Garde une trace de l'avancement. » |
| Suppression d'une carte (Réserve, Panthéon), ajout au corps | « …ainsi que ses {n} photos du journal. » |

## Impact sur le modèle de données

- Table **`card_photos`** :
  - `id uuid pk default gen_random_uuid()`
  - `card_id uuid not null references cards(id) on delete cascade`
  - `user_id uuid not null default auth.uid() references auth.users(id)`
  - `storage_path text not null` — `{user_id}/{card_id}/{id}.webp`
  - `caption text check (char_length(caption) <= 280)`
  - `width integer`, `height integer`
  - `created_at timestamptz not null default now()`
  - RLS propriétaire `for all using/with check (user_id = auth.uid())`, comme `cards`.
- Bucket **`card-journal`**, privé. Policies `storage.objects` : lecture, écriture et suppression limitées au dossier `{auth.uid()}/…`.

## Critères d'acceptation

- [ ] Onglets « Quêtes · Journal (n) » dans l'inspecteur, à l'Exposition et au Panthéon.
- [ ] Ajout multiple avec compression WebP 1600 px et progression par photo ; rejet des formats illisibles.
- [ ] Quota de 12 photos et statuts (`HAND`, `ARCHIVED` ; refus en `DECK`) vérifiés côté serveur.
- [ ] Visionneuse : swipe, clavier, Escape, légende éditable, suppression confirmée.
- [ ] Bucket privé : une URL non signée ou l'URL d'un autre utilisateur renvoie une erreur (test d'isolation RLS, job `rls-db`).
- [ ] Supprimer une carte supprime ses objets Storage (test) ; un échec de purge bloque la suppression.
- [ ] L'ajout d'une photo met à jour `last_activity_at`.
- [ ] Trois états UI (loading, error, empty) dans l'onglet Journal.

## Hors périmètre

- Photo utilisée comme illustration de la carte.
- Partage public d'une photo ou du journal.
- Vidéo.
