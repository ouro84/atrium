# Intégration Dodojo — envoi de quêtes et synchro retour

> Cycle de refonte, issue [#151](https://github.com/ouro84/atrium/issues/151) (réécrite dans [#149](https://github.com/ouro84/atrium/issues/149)). Règles : **RG-25**, **RG-26** (`SPECS_FONCTIONNELLES.md`). Décision d'architecture : **ADR-09** (`ADR.md`).
> Ordre d'exécution : après D. Dodojo : repo voisin `../TODOGaming`, prod <https://dodojo.vercel.app>, projet Supabase distinct. **Aucune modification du repo Dodojo.**

## Problème résolu

Dodojo est l'application de tâches du quotidien (« aujourd'hui »). Atrium décrit le projet, Dodojo planifie la journée. Sans pont, l'utilisateur recopie ses quêtes à la main puis coche deux fois. L'intégration envoie une quête ou une sous-étape vers Dodojo et rapatrie chaque soir les coches faites dans Dodojo.

## Contrat Dodojo utilisé

- Serveur **MCP** : `POST /api/mcp`, JSON-RPC, authentification **OAuth 2.1** (PKCE, enregistrement dynamique RFC 7591, révocation `/oauth/revoke`).
- Outils : `add_task` (dont `parent_id` pour une sous-tâche) et `list_tasks`.
- Le webhook de Dodojo ne suffit pas : il n'accepte que `{title}`, sans sous-tâches.
- **Piège :** `list_tasks` renvoie du **texte**, pas du JSON. Une ligne d'en-tête `Tâches du <AAAA-MM-JJ> — N active(s) sur M :`, puis une ligne par tâche `[x] <uuid> — titre` (ou `[ ]`), tiret U+2014 ; sous-tâches indentées de **2 espaces** ; suffixe optionnel ` · deadline HH:MM · EN RETARD` (séparateur U+00B7). Jour vide : `Aucune tâche pour le <date>.` Les tâches abandonnées n'apparaissent pas. Parsing par regex stricte sur le début de ligne (case + uuid), couvert par un test de contrat sur une sortie réelle enregistrée.
- `add_task` renvoie aussi du texte : `Tache ajoutee (id <uuid>) pour le <date>. …` (tâche) ou `Sous-tâche ajoutée (id <uuid>).` (sous-tâche). Titre ≤ 140 caractères comptés en `.length` JS. `parent_id` : tâche de premier niveau seulement (pas de sous-sous-tâche).
- « Aujourd'hui » = jour local de l'utilisateur dans Dodojo (`profiles.timezone`), pas le jour UTC.
- Transport MCP : JSON-RPC sans état, réponse JSON (ni SSE ni session). Token invalide ou expiré → 401 au corps vide.
- OAuth : client public (aucun secret), access token 1 h, refresh token **à rotation** (l'ancien renvoie `invalid_grant`). Le login Dodojo **ignore `next`** : l'utilisateur doit déjà être connecté à Dodojo dans son navigateur, d'où le texte d'aide de `/profil`.
- Pas de `DELETE` : un doublon créé dans Dodojo y est définitif. Pas d'URL par tâche : on lie l'accueil de Dodojo.

## Parcours utilisateur

### Connexion (`/profil`)

1. Section **Dodojo**, état : *absent* → bouton **« Connecter Dodojo »**.
2. Au clic : enregistrement dynamique du client (RFC 7591) avec `redirect_uri = <origine courante>/api/dodojo/callback` (fonctionne en prod comme en preview), puis redirection vers l'autorisation Dodojo (scopes `tasks:read tasks:write`, PKCE).
3. Retour sur `/api/dodojo/callback` : échange du code, chiffrement et stockage des tokens, retour sur `/profil` avec l'état **connecté**.
4. États visibles : **connecté** (« Déconnecter », « Synchroniser maintenant ») · **à reconnecter** (« Reconnecter ») · **absent**.

### Envoi (inspecteur, carte `HAND`)

1. Menu **« ⋯ »** d'une quête ou d'une sous-étape non cochée → **« Envoyer vers Dodojo »**.
2. Succès : toast « Envoyé dans Dodojo » + lien « Ouvrir Dodojo » ; l'élément porte le badge **« Dans Dodojo »**.
3. Élément déjà envoyé : l'entrée devient « Renvoyer vers Dodojo », avec confirmation.

### Synchro retour

- Chaque soir, le cron coche dans Atrium les éléments cochés dans Dodojo.
- À la prochaine ouverture de `/exposition`, toast « {n} élément(s) coché(s) via Dodojo depuis ta dernière visite. » ; badge **« Coché via Dodojo »** sur les éléments concernés.
- **« Synchroniser maintenant »** dans `/profil` exécute la même synchro à la demande.

## Règles métier

### RG-25 — Connexion et envoi vers Dodojo

- **Connexion :** client MCP OAuth 2.1. `client_id` enregistré dynamiquement et stocké par utilisateur ; verifier PKCE et `state` dans un cookie httpOnly à durée courte. « Déconnecter » appelle `/oauth/revoke`, puis supprime la connexion.
- **Stockage des tokens :** access et refresh tokens **chiffrés en AES-GCM** côté applicatif (`lib/crypto.ts`, clé `DODOJO_TOKEN_ENC_KEY`), jamais renvoyés au navigateur. L'UI ne voit qu'un état : connecté / à reconnecter / absent. Seul un **refus définitif** du refresh (400 `invalid_grant` / `invalid_request`, ou tokens indéchiffrables) fait passer l'état à **à reconnecter** ; une panne passagère (5xx, 429, réseau) laisse l'état inchangé. Un refresh concurrent (cron + action utilisateur) ne doit jamais faire passer une connexion saine à « à reconnecter » : écriture conditionnelle sur l'ancien refresh token, relecture avant de conclure au refus.
- **Visibilité de l'entrée « Envoyer vers Dodojo » :** masquée si absent ; si à reconnecter, visible et mène à « Connexion Dodojo expirée — reconnecte-la dans ton profil » + lien `/profil` ; active si connecté.
- **Conditions d'envoi** (vérifiées côté serveur) : carte `HAND`, élément **non coché**.
- **Conversion :**
  - quête sans sous-étape → une tâche ;
  - quête avec sous-étapes → une tâche + une sous-tâche (`add_task` avec `parent_id`) par sous-étape **non cochée** ; les sous-étapes cochées ne sont jamais envoyées ;
  - sous-étape seule → une tâche.
- **Titre :** `<tâche> · <titre du projet>` (titre du projet = `origin_title`, repli `name_base`, tronqué à 40 caractères), **140 caractères max** : au-delà, la partie `<tâche>` est tronquée avec « … ». **Jour :** aujourd'hui (défaut Dodojo).
- Une **sous-tâche** (sous-étape envoyée avec sa quête) porte son libellé seul : sa tâche parente porte déjà le projet.
- **Traçage :** `dodojo_task_id` et `dodojo_sent_at` enregistrés sur la quête ou la sous-étape à chaque tâche créée.
- **Échec partiel :** arrêt au premier échec ; les ids déjà créés sont conservés ; message « Envoi partiel ({n}/{m}) — réessayer ». La relance n'envoie que ce qui manque (éléments sans `dodojo_task_id`). L'entrée reste « Envoyer vers Dodojo » tant qu'un élément non coché de la quête n'a pas d'id ; elle devient « Renvoyer vers Dodojo » quand tout est envoyé.
- **Renvoi :** possible après confirmation. Il crée de nouvelles tâches et remplace les ids enregistrés.

### RG-26 — Synchro retour depuis Dodojo

- **Déclenchement :** cron Vercel `0 21 * * *` (UTC, avant minuit à Paris toute l'année) sur `/api/cron/dodojo-sync`, protégé par `CRON_SECRET` (comparaison en temps constant). Le cron utilise la **clé service** : exception documentée dans ADR-09, **limitée à cette route**. « Synchroniser maintenant » exécute le même code sous la session de l'utilisateur (RLS normale, sans clé service).
- **Source :** `list_tasks(today)` pour chaque connexion à l'état connecté ; parsing texte par regex stricte. Une ligne qui ne matche pas est ignorée et loggée.
- **Règles d'application :**
  - il **coche seulement**, jamais de décoche ;
  - uniquement les ids envoyés par Atrium (`dodojo_task_id` connu pour cet utilisateur) ;
  - uniquement les **feuilles au moment de la synchro** : une sous-étape, ou une quête sans sous-étape ; la quête parente se déduit (RG-07) ;
  - les cartes qui ne sont pas en `HAND` sont sautées ;
  - les tâches abandonnées sont ignorées (seul le marqueur `[x]` compte) ;
  - l'archivage et la montée de stade s'appliquent normalement ;
  - `last_activity_at` (RG-22) et `synced_from_dodojo_at` sont mis à jour.
- **Taux de couverture accepté :** environ 20 % des cas manqués (tâche cochée un autre jour, abandonnée, etc.). Pas de rattrapage.
- **Éléments modifiés après envoi** (A, E) :
  - renommage : pas de propagation, la tâche Dodojo garde l'ancien titre ;
  - suppression : la tâche reste orpheline dans Dodojo ; la synchro ignore les ids inconnus ;
  - ajout de sous-étapes ou découpage IA d'une quête envoyée sans sous-étape : la quête n'est plus une feuille, la synchro ne la coche plus via son ancien id. Le badge « Dans Dodojo » reste ; les nouvelles sous-étapes sont envoyables séparément.
- **Retour visuel :** badge « Coché via Dodojo » ; toast au prochain chargement de `/exposition` (horodatage de dernière visite en `localStorage`) ; célébration rejouée **seulement** sur un changement de stade (stade vu par carte mémorisé en `localStorage`, comparé au chargement). Une carte archivée par la synchro est annoncée dans le toast.
  - Toast : les cartes archivées par la synchro sont annoncées (« « {projet} » a rejoint le Panthéon. », ou « {k} cartes ont rejoint le Panthéon. »). Première visite : aucun toast.

## Textes

| Cas | Texte |
|---|---|
| Envoi réussi | « Envoyé dans Dodojo » + lien « Ouvrir Dodojo » |
| Envoi partiel | « Envoi partiel ({n}/{m}) — réessayer » |
| Renvoi | **Renvoyer vers Dodojo ?** — Déjà envoyé le {date}. Un nouvel envoi crée un doublon, que Dodojo ne permet pas de supprimer. · Renvoyer · Annuler |
| Connexion expirée | « Connexion Dodojo expirée — reconnecte-la dans ton profil. » |
| Déconnexion | **Déconnecter Dodojo ?** — Les tâches déjà envoyées restent dans Dodojo. La synchronisation s'arrête. |
| Toast de retour | « {n} élément(s) coché(s) via Dodojo depuis ta dernière visite. » |
| Synchroniser maintenant | « {n} élément(s) coché(s) » / « Rien de nouveau dans Dodojo. » / « Synchronisation impossible — réessaie plus tard. » |
| OAuth refusé ou en erreur | Retour sur `/profil` : « Connexion à Dodojo annulée ou impossible. » |
| Profil, état absent ou à reconnecter | « Connecte-toi d'abord à Dodojo dans ce navigateur, puis reviens ici. » + lien « Ouvrir Dodojo » |
| Profil, état à reconnecter | « Connexion Dodojo expirée. » + « Reconnecter » |
| Profil, état connecté | « Connecté à Dodojo. » + « Déconnecter » |
| Envoi impossible (aucune tâche créée) | « Envoi vers Dodojo impossible — réessaie plus tard. » |
| Envoi partiel | action de toast « Réessayer » (relance de l'envoi du manquant) |
| Connexion expirée (menu « ⋯ ») | toast + action « Ouvrir le profil » (`/profil`) |
| Élément coché ou déjà envoyé (refus serveur) | « Cet élément est déjà coché. » / « Déjà envoyé dans Dodojo. » |
| Envoi déjà en cours sur la quête | « Un envoi vers Dodojo est déjà en cours pour cette quête. » |

## Impact sur le modèle de données

- Table **`dodojo_connections`** (une ligne par utilisateur, RLS propriétaire) :
  - `user_id uuid pk references auth.users(id) on delete cascade default auth.uid()`
  - `client_id text not null`
  - `access_token_enc text not null`, `refresh_token_enc text not null` (AES-GCM, IV inclus)
  - `expires_at timestamptz not null`
  - `status text not null check (status in ('connected', 'reconnect'))`
  - `last_synced_at timestamptz`, `created_at`, `updated_at`
- **`quests`** et **`quest_steps`** : `dodojo_task_id text`, `dodojo_sent_at timestamptz`, `synced_from_dodojo_at timestamptz`.
- Variables d'environnement : `DODOJO_TOKEN_ENC_KEY` (32 octets, base64), `CRON_SECRET`, `DODOJO_BASE_URL` (défaut `https://dodojo.vercel.app`).
- Routes : `/api/dodojo/callback`, `/api/cron/dodojo-sync`. Le cron est appelé sans session : la route doit être exemptée de la garde de session du middleware et protégée par `CRON_SECRET`.

## Critères d'acceptation

- [ ] Connexion OAuth complète (enregistrement dynamique, PKCE, callback) en prod et en preview.
- [x] Tokens chiffrés en base ; aucun token ni `client_id` dans une réponse au navigateur.
- [x] Refresh en échec → état « à reconnecter ».
- [x] Envoi d'une quête, d'une quête avec sous-étapes et d'une sous-étape seule ; sous-étapes cochées exclues ; titre au format et tronqué à 140.
- [x] Échec partiel : arrêt, ids conservés, relance qui n'envoie que le manquant (test).
- [x] Refus serveur hors `HAND` ou sur un élément coché.
- [x] **Test de contrat** du parsing de `list_tasks` sur une sortie texte réelle (indentation, `[x]`, `[ ]`, ligne invalide).
- [x] Synchro : coche seulement, feuilles seulement, ids connus seulement, cartes `HAND` seulement ; archivage et montée de stade appliqués (tests).
- [x] Route cron : 401 sans `CRON_SECRET` valide ; comparaison en temps constant.
- [x] Clé service utilisée uniquement dans `/api/cron/dodojo-sync` ; « Synchroniser maintenant » sous la session utilisateur.
- [x] Pastille « Dans Dodojo » dans le bandeau « Prochaines quêtes » (`NextQuestRow.badges`, `id: 'dodojo'`, emplacement prévu par #159).
- [x] Toast de retour, badges « Dans Dodojo » et « Coché via Dodojo ».
- [x] `CLAUDE.md` mis à jour : piège du parsing texte de `list_tasks`, exception de la clé service limitée au cron.

## Hors périmètre

- Décoche depuis Dodojo, propagation des renommages ou suppressions vers Dodojo.
- Choix du jour de la tâche (toujours aujourd'hui).
- Toute modification du repo Dodojo.
