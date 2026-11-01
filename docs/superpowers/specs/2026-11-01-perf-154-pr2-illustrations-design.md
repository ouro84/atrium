# Perf #154, PR 2 — illustrations en `next/image`

> Suite de `2026-10-22-perf-visuelle-cartes-issue-154-design.md` (état des lieux, mesures, découpage). PR 1 fusionnée
> (#233) : Exposition mobile 3 111 → 1 869 Ko. Cette PR s'attaque aux images de carte.

## Constat

Chaque `CardBase` rend jusqu'à 7 `<img>` bruts (`components/card/CardBase.tsx` : `ArtLayer` = décor + détourage ou
illustration brute ; LR : statue + ombre + copie éclairée + statue précédente pendant le fondu) :
- illustrations et détourages 1024×720 servis dans ~151×107 px CSS (×11 de pixels sur écran 2x), 19 Ko à 1 Mo chacun
  en prod (4 cartes réelles sur 8 au-dessus de 500 Ko) ;
- décors `public/decors/*.webp` 720×1008 pour le même emplacement ;
- aucun `loading`, aucun `sizes`, aucun `decoding` : tout part à la fois, y compris les cartes hors écran.

## Décisions

1. **`next/image` avec `width`/`height` d'origine, sans `fill`.** Le CSS actuel (`.artImage`, `.artCutout`, `.artDecor`,
   `.lrStatue*`) fixe déjà la taille et la position ; `next/image` sans `fill` n'ajoute que `srcset`, `sizes`,
   `loading`, `decoding` et `style="color:transparent"`, donc aucune règle CSS ne change. Dimensions d'origine :
   illustrations et détourages 1024×720, décors 720×1008.
2. **Un composant `CardImage`** (`components/card/CardImage.tsx`) enveloppe `next/image` : valeurs par défaut du projet
   (`sizes`, `quality`), et **repli** : sur la première erreur de chargement (optimiseur indisponible, quota Vercel
   dépassé, hôte non déclaré), il rend la même image en `unoptimized` (URL brute, comportement d'avant la PR) ; seule une
   seconde erreur appelle le `onError` du parent (qui déclenche déjà le repli détourage → illustration brute, RG-10).
   *Exception décors (ruling du lead, 2026-11-01)* : noms de fichier stables, donc jamais optimisés (le TTL d'un an servirait un décor régénéré périmé) ; `<img>` simples, lazy, `decoding="async"`.
3. **Configuration `images`** dans `lib/image-config.ts` (module pur, imports relatifs, branché dans `next.config.ts`) :
   `remotePatterns` limité au dossier public `card-art` de l'hôte de `NEXT_PUBLIC_SUPABASE_URL`, `formats: ['image/webp']`
   (pas d'AVIF : coût d'encodage), peu de largeurs (moins de variantes à produire), `minimumCacheTTL` d'un an : les URL
   d'illustration portent `?v=<Date.now()>` et changent à chaque régénération.
4. **`sizes` par contexte**, presets nommés dans `lib/card-image-sizes.ts` (`CARD_IMAGE_SIZES.exposition|reserve|pantheon|
   inspector|fullscreen|reveal|default`), choisis par l'appelant via une prop `imageSizes` de `CardBase`.
5. **Priorité** : les deux premières cartes de l'Exposition se chargent tout de suite (`imagePriority`), toutes les
   autres en `loading="lazy"`. Les copies de la LR (ombre, éclairée) et la statue précédente ne sont montées qu'en main,
   inchangé.
6. **Service worker** : `app/sw.ts` laisse passer `/_next/image` vers les règles `defaultCache` de Serwist (cache
   `next-image`, stale-while-revalidate) ; le domaine Supabase reste `NetworkOnly` (les images ne le touchent plus
   directement que dans le repli).

## Hors périmètre

Miniatures générées au stockage (alternative écartée : migration et rattrapage du stock), `CardJournal`/`PhotoViewer`
(photos du journal, pas des cartes), polling (PR 3), calques de l'inspecteur (PR 4).

## Critères

- Exposition mobile, images transférées : réduction d'au moins 40 % de plus par rapport à la PR 1 sur le jeu de mesure
  (art synthétique 1024×720) ; aucune différence visible sur les captures figées (écart moyen ≤ 1/255 attendu hors
  rééchantillonnage ; contrôle visuel du lead).
- Aucun `<img>` d'illustration ou de décor hors `CardImage` dans `components/` (garde par test).
- Le repli `unoptimized` est testé ; la CI e2e passe sur le build de production (optimiseur réel).
