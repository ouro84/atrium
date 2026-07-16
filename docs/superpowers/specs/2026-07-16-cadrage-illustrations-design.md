# Cadrage des illustrations générées — corriger les têtes coupées

> 2026-07-16 — retour utilisateur : trop régulièrement, la tête des illustrations générées est hors-cadre/coupée.

## Root cause (investigation)

La cascade d'image (issue #25) a 3 fournisseurs : Cloudflare Workers AI (`@cf/black-forest-labs/flux-1-schnell`), Hugging Face, Pollinations. Les deux derniers acceptent déjà `width`/`height` (`lib/image-gen.ts:105,127`) et demandent directement le ratio cible (`CARD_ART_WIDTH`/`CARD_ART_HEIGHT`, 1024×720, soit le ratio réel de `.artZone` — 10/7).

**Cloudflare `flux-1-schnell` n'accepte ni `width` ni `height`** (confirmé sur la doc officielle : seuls `prompt` et `steps` existent). Il renvoie donc systématiquement un carré natif. Le crop serveur (`normalizeToCardArt`, `sharp` + `fit: 'cover'` + `position: sharp.strategy.attention`, `lib/image-gen.ts:168-182`) doit alors retirer **~25% de la hauteur** pour matcher 1024×720. `attention` est une heuristique de saillance générique (bords/saturation/teintes de peau), pas une détection de visage — sur un crop aussi agressif, elle rate régulièrement la tête. `STYLE_SUFFIX` (`lib/image-gen.ts:21-24`) ne donne par ailleurs aucune consigne de marge/headroom autour du sujet, ce qui aggrave le problème pour les 3 fournisseurs (y compris HF/Pollinations dans une moindre mesure).

Cloudflare a sorti (GA, janvier 2026) `@cf/black-forest-labs/flux-2-klein-4b`, qui accepte `width`/`height` (256–1920, défaut 1024×768) avec le même nombre de steps fixe (4) que `flux-1-schnell`.

**Décision validée avec l'utilisateur** : remplacer `flux-1-schnell` par `flux-2-klein-4b` en demandant directement `CARD_ART_WIDTH`/`CARD_ART_HEIGHT`, **et** ajouter une consigne de headroom dans `STYLE_SUFFIX` en filet de sécurité pour les 3 fournisseurs. Compromis accepté : coût ~1,8× plus élevé en neurones (~104 vs ~58 neurones/image), qualité/cohérence a priori meilleure (génération FLUX.2 plus récente que FLUX.1), à valider visuellement une fois en prod (pas testable en local, ni clé Cloudflare ni environnement de test image ici).

## Changements

1. **`lib/image-gen.ts` — `callCloudflare`** : changer l'URL du modèle (`flux-1-schnell` → `flux-2-klein-4b`) et le corps de la requête pour ajouter `width: WIDTH, height: HEIGHT` (comme HF/Pollinations). Le parsing de la réponse (`body.result.image`, base64) reste inchangé — même famille de wrapper `{success, result: {image}}` que les autres modèles Workers AI (à vérifier au premier appel réel en prod ; `normalizeToCardArt` reste un filet de sécurité si la forme diffère malgré tout).
2. **`STYLE_SUFFIX`** : ajouter une clause explicite de marge, ex. `, full-body shot with generous headroom above the head, subject never touching the frame edges`. `normalizeToCardArt`/`sharp.strategy.attention` restent en place inchangés (défense en profondeur, utile même à ratio quasi-identique si le sujet déborde légèrement).
3. **Documentation** : mettre à jour `app/api/generate/CLAUDE.md` (l'entrée existante sur le crop Cloudflare référence explicitement `flux-1-schnell` et le taux de crop 25% — à corriger) et le bloc de commentaire `lib/image-gen.ts:26-38`.

## Tests

- `lib/image-gen.test.ts` : mettre à jour le mock/fixture Cloudflare (nouvelle URL, nouveau corps de requête avec width/height) ; le test de non-régression du crop `attention` (sujet contrasté hors centre) reste valide tel quel, aucune régression attendue sur HF/Pollinations.
- Pas de test e2e dédié (génération d'image = best-effort RG-10, hors périmètre du smoke déjà existant).

## Hors périmètre

- Pas d'ajout de détection de visage dédiée (aucune lib existante dans le projet, coût/complexité disproportionnés pour ce bug).
- Pas de script de validation live équivalent à `check:gemini` pour les images — amélioration future possible, non demandée ici.
