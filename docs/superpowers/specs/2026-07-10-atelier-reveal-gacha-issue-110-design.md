# Atelier — reveal gacha/pioche TCG à la création (issue #110)

> Date : 2026-07-10
> Issue GitHub : [#110](https://github.com/ouro84/atrium/issues/110) — « animation de révélation façon gacha/pioche TCG à l'Atelier »

## Contexte / problème

`AtelierForm.tsx` (Client Component) gère aujourd'hui la création d'une carte avec un state minimal : `loading` (bool) + `error` (string|null). Au submit : `setLoading(true)` → `fetch('/api/generate', POST)` → attend la réponse JSON complète → `router.push('/exposition' | '/reserve')` selon `data.status`. Seul feedback visuel pendant l'attente : bouton disabled + texte "Invocation en cours…", champs `disabled`. Aucun skeleton, aucune mise en scène.

`app/api/generate/route.ts` répond dès que le texte de la carte est généré et inséré en base (`cardId` + `status` dans le JSON) — la génération des illustrations (3 stades base/nv1/nv2, cascade providers) est déclenchée **après** la réponse HTTP via `after()` (`lib/card-creation.ts`, issue #94), en arrière-plan côté serveur. Au moment du redirect actuel, `image_url_base` peut donc encore être `null` en base.

Constat produit (interview 2026-07-09) : la création manque de mise en scène par rapport à l'identité "jeu de cartes à collectionner" du produit — pas assez dans l'esprit pioche/gacha façon Pokémon TCG Pocket.

## Comportement cible

### Vue d'ensemble du flow

1. Submit du formulaire → un overlay plein écran (`position: fixed`, remplace visuellement le formulaire) s'affiche immédiatement.
2. **Phase "étapes cosmétiques"** : une séquence de 4-5 messages textuels s'enchaîne, ~2-2.5s chacun (délai fixe, indépendant de la vraie latence réseau — le `fetch('/api/generate')` tourne en parallèle pendant ce temps). Les messages sont tirés aléatoirement (sans répétition dans une même séquence) parmi un pool d'environ 15 phrases thématiques (ex. "Détermination de la rareté...", "Construction des quêtes...", "Découverte du lieu de naissance...", "Examen du lore...", "Forge du matériel...", "Calcul de la difficulté...", etc.).
3. Une fois **les deux conditions réunies** (réponse `/api/generate` reçue **et** durée minimale de la phase 2 écoulée), passage à la **phase "poll illustration"** : poll `GET` périodique (toutes les 1.5-2s) d'un endpoint qui expose `image_url_base` de la carte créée, jusqu'à ce qu'elle soit non-null, avec un timeout de 20-30s. Un bouton/lien "Passer" reste visible en permanence dès le début de cette phase et permet de sortir immédiatement vers la phase 4.
4. **Phase "suspense rareté"** : juste avant d'afficher le recto final, halo coloré (neutre → or pour UR → violet/prismatique pour LR) + micro-shake dont l'intensité (amplitude/vitesse) croît avec la rareté de la carte obtenue. Respecte `prefers-reduced-motion: reduce` (halo statique, pas de shake — même principe que le tilt existant de `CardBase.tsx`).
5. **Reveal final** : la carte apparaît avec son habillage holo/holo-supreme déjà actif (classes existantes `.cardHolo`/`.cardHoloSupreme`, indépendant de ce reveal — voir issue #111 pour leur renforcement, hors périmètre ici). Un bouton/action permet de continuer → déclenche le `router.push` existant vers `/exposition` ou `/reserve` selon `status`.

### Cas d'erreur

Si `/api/generate` répond en erreur (après le retry LLM existant) **pendant que la séquence d'étapes cosmétiques tourne** : l'étape textuelle en cours se termine proprement (pas de cut brutal), puis l'overlay se ferme et le formulaire réapparaît avec le message d'erreur existant (`role="alert"`), comme aujourd'hui. Si l'erreur survient pendant la phase "poll illustration" (ne devrait pas arriver — la carte existe déjà en base à ce stade ; un échec image est best-effort et ne remonte jamais d'erreur bloquante, cf. RG-10), le poll expire simplement au timeout et bascule en fallback sans image.

### Fallback sans image (timeout ou clic "Passer")

Le reveal se fait sans illustration (silhouette/placeholder existant de `CardBase`, cf. gestion `null` déjà en place). L'image apparaîtra plus tard normalement quand l'utilisateur consultera la carte sur `/exposition` ou `/reserve` (comportement best-effort inchangé de l'issue #94/#25).

## Composants touchés

| Fichier | Changement |
|---|---|
| `components/atelier/AtelierForm.tsx` | Remplace le state `loading`/`error` binaire par une state machine d'étapes (`idle \| revealing \| error`). Le submit déclenche le montage de `RevealOverlay` et lui délègue le `fetch` + le polling. |
| `components/atelier/RevealOverlay.tsx` (nouveau) | Composant client autonome : gère la séquence de messages aléatoires, le timing (`setTimeout`/`setInterval`), le poll image, le bouton "Passer", l'effet halo+shake, le reveal final, et appelle un callback `onComplete(status)` / `onError(message)` vers `AtelierForm`. |
| `components/atelier/reveal-messages.ts` (nouveau) | Pool des ~15 messages cosmétiques (constante exportée, pure, testable — tirage aléatoire fait dans `RevealOverlay`). |
| `app/api/generate/route.ts` | Aucun changement de contrat sur la réponse existante (`cardId`, `status`). |
| `lib/supabase/client.ts` (existant, réutilisé) | Le poll interroge directement `image_url_base` via le client Supabase browser (`createBrowserClient().from('cards').select('image_url_base').eq('id', cardId).single()`) — RLS déjà scopée par `user_id = auth.uid()`, la carte appartient à l'utilisateur connecté, pas besoin d'une route dédiée ni de clé service. Pas de nouvelle route API. |
| `components/card/CardBase.module.css` / `CardBase.tsx` | Pas de changement structurel — le halo/shake de la phase suspense est un effet propre à `RevealOverlay` (calque au-dessus/autour de la carte), pas une modification des classes `.cardHolo`/`.cardHoloSupreme` elles-mêmes. |

## Timing (constantes)

- `REVEAL_STEP_MS` ≈ 2000-2500ms par étape cosmétique.
- Nombre d'étapes par séquence : 4-5, tirées sans répétition depuis le pool de ~15 messages.
- `IMAGE_POLL_INTERVAL_MS` ≈ 1500-2000ms.
- `IMAGE_POLL_TIMEOUT_MS` ≈ 20000-30000ms.
- Ces constantes vivent dans `RevealOverlay.tsx` ou un fichier de config dédié, pas hardcodées inline (cohérent avec `COMPLETE_CELEBRATION_MS` existant dans `CardInspector.tsx`).

## Accessibilité

- `prefers-reduced-motion: reduce` : halo devient statique, shake désactivé (même pattern que le tilt `holo-supreme` existant).
- L'overlay doit être annoncé correctement (`role="status"`/`aria-live="polite"` sur le texte d'étape courante, pour lecteurs d'écran) et piéger le focus (pas d'interaction possible avec le formulaire masqué en dessous) tant qu'il est monté.
- Bouton "Passer" toujours atteignable au clavier.

## Tests

- `RevealOverlay.test.tsx` (nouveau) : séquence d'étapes respecte le timing minimal même si le fetch résout immédiatement (mock timers) ; transition vers poll une fois texte prêt ET durée minimale écoulée ; poll s'arrête dès `imageUrl` non-null ; timeout déclenche le fallback ; clic "Passer" sort immédiatement à tout moment ; erreur `/api/generate` pendant la séquence termine l'étape en cours puis remonte l'erreur ; halo/shake désactivés sous `prefers-reduced-motion`.
- `AtelierForm.test.tsx` : le submit monte `RevealOverlay` au lieu du spinner actuel ; `onComplete` déclenche bien le `router.push` selon `status` ; `onError` réaffiche le formulaire + message.
- e2e (`e2e/core-loop.spec.ts` ou nouveau spec) : parcours complet de création avec l'overlay, vérifier l'arrivée sur `/exposition` ou `/reserve` en fin de séquence (avec `IMAGE_GEN_DISABLE=true` en CI, le poll doit donc pouvoir timeout proprement sans bloquer le test — prévoir un timeout de test cohérent, ou un moyen de forcer le "Passer" dans le test).

## Hors périmètre

- Le renforcement visuel des effets holo/holo-supreme eux-mêmes (gradient tournant, particules) est traité par l'issue #111 — ce reveal ne fait que réutiliser les classes existantes telles quelles.
- Pas de nouvelle dépendance d'animation (framer-motion, gsap, etc.) — tout reste CSS pur + `setTimeout`/`setInterval`, cohérent avec le reste du projet (aucune lib d'animation dans `package.json`).
- Pas de changement au contrat de `/api/generate` (toujours `{ cardId, status }`).
- Pas de changement au flow best-effort des illustrations (issue #25/#94) — le reveal ne fait qu'observer l'état existant via poll, il ne modifie ni la génération ni le stockage.
