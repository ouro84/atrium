# scripts/salles

Matières des salles (« Cabinet des feuilles », PR 0a, issues #190-#197). Ces scripts produisent
`public/salles/tex/` et `public/salles/lumiere/`. Ce sont des ports **verbatim** des outils du
prototype retenu du concours des salles (`docs/superpowers/prototypes/concours-salles-2/d/boucle-11/tools/`
et `…/d/boucle-12/tools/`, dossier non suivi par git) : leurs sorties sont identiques octet pour octet
aux fichiers du prototype.

**Ne jamais éditer les WebP à la main** : modifier le script, relancer, contrôler visuellement, commiter.

## Commandes

```sh
node scripts/salles/gen-textures.mjs [outDir]   # défaut : public/salles/tex
node scripts/salles/gen-lumieres.mjs [outDir]   # défaut : public/salles/lumiere
git status --porcelain public/salles            # doit rester vide après une relance
```

**Reproductibilité** : elle vaut pour la version de `sharp` du `package-lock` (0.35.3 à l'écriture).
Après une montée de `sharp`, relancer les deux scripts, contrôler visuellement les textures et les
lumières, et commiter le diff dans la même PR que la montée.

Fichiers partagés : `lib.mjs` (port de `gen-tex.cjs` l. 6-23, 59-66, 153-160 : `mulberry32`,
`makeNoise` signé, `clamp`, `smooth`, `saveSigned`, `light`, `boxBlur`).

## Textures (`public/salles/tex/`, `gen-textures.mjs`)

| Fichier | Taille | Source du prototype | Graines / paramètres |
|---|---|---|---|
| `paper-1..6.webp` | 256² | `gen-tex.cjs`, `paper()` | table `PAPER` : `[11, 4, 120]`, `[23, 6, 160]`, `[37, 3, 90]`, `[41, 8, 200]`, `[53, 5, 140]`, `[67, 4, 110]` (graine, cellules, fibres) ; WebP q 82 |
| `cloth-1..5.webp` | 256² | `gen-tex.cjs`, `cloth()` | graine `101 + k * 17` ; WebP q 82 |
| `plaster-1..5.webp` | 384² | `gen-tex.cjs`, `plaster()` | graine `701 + k * 29` ; WebP q 72 |
| `badigeon-1..5.webp` | 384² | `badigeon.cjs` | recadrages `CROPS` de 640² dans la photo source, réduits à 384² ; WebP q 80 |
| `ink.webp` | 160² | data-URL de `--mat-ink`, `d/boucle-11/salles.css:64` | **entrée commitée telle quelle**, non régénérée |

- **Badigeon** : la seule entrée non reproductible est la photo source
  `scripts/salles/sources/badigeon-source.jpg` (JPEG 1024², sha256
  `5461f7337d4c9aeb37d61a244e2e83e349dc14e6352ee1514a6f7a6257fa501a`), sortie brute de Cloudflare
  `@cf/black-forest-labs/flux-2-klein-4b` (boucle 5 du concours), prompt « flat photo of a tadelakt lime
  plaster wall, warm ochre, cloud-like variations, trowel marks ». Le script en garde la luminance,
  soustrait l'éclairage (flou de 160 px), rend chaque recadrage tuilable et l'encode en RGBA signé.
  Ne jamais la régénérer (appel payant, sortie non déterministe).
- **Encre** : `ink.webp` (sha256 `998469896e893e8210e53bbf1dbbbda5e7fb5b2eec9a857549e90158bc3486e4`) est le
  masque des tampons, décodé de la data-URL base64 du prototype. Son ré-encodage à 160 px n'est pas
  documenté dans le prototype : il est commité tel quel. Le changer impose de relancer
  `lib/__tests__/design-contrast.test.ts` (tampons composés).
