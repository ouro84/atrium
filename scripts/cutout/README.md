# Lot de détourage local (issue #188)

Détoure les illustrations de cartes qui n'ont pas de `cutout_url_<stade>` : cartes
d'avant #188 et stades où la clé chroma de `lib/chroma-key.ts` a refusé (fond non
uni, premier plan hors bornes). Modèle : BiRefNet (`birefnet-general-lite`, via
[rembg](https://github.com/danielgatis/rembg), licence MIT). Le script uploade un
WebP avec alpha dans `card-art/{card_id}/{stage}-cutout.webp` et écrit
`cutout_url_<stade>`.

**À lancer en local uniquement.** Jamais dans Vercel ni en GitHub Actions : le
modèle pèse environ 224 Mo et la clé service contourne RLS.

## Installation

Depuis la racine du dépôt (Windows, Git Bash) :

```bash
python -m venv scripts/cutout/.venv
scripts/cutout/.venv/Scripts/python -m pip install -r scripts/cutout/requirements.txt
```

Les versions sont épinglées dans `requirements.txt`. Vérifié sous Python 3.14.5 :
`onnxruntime` et `rembg` ont des roues 3.14. Si une future version casse
l'installation sous Python 3.14, créer le venv avec `py -3.12 -m venv scripts/cutout/.venv`.

Le modèle (~224 Mo) est téléchargé au premier lancement dans
`%USERPROFILE%\.rembg\models\birefnet-general-lite\`. **Piège constaté** : derrière un
proxy ou un antivirus qui réécrit les certificats, ce téléchargement échoue avec
`SSLCertVerificationError` (Python n'utilise pas le magasin de certificats de
Windows). Contournement : télécharger le fichier avec `curl` (qui utilise Schannel)
et le copier à la main :

```bash
curl -L -o birefnet-general-lite.onnx https://github.com/danielgatis/rembg/releases/download/v0.0.0/BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx
mkdir -p ~/.rembg/models/birefnet-general-lite
mv birefnet-general-lite.onnx ~/.rembg/models/birefnet-general-lite/
```

(somme MD5 attendue : `4fab47adc4ff364be1713e97b7e66334`.)

Les appels Supabase du script passent par `truststore` (dans `requirements.txt`), qui utilise le magasin de certificats du système : sans lui, le même proxy faisait échouer le lot avec `CERTIFICATE_VERIFY_FAILED`. Après une mise à jour de `requirements.txt`, relancer `pip install -r`.

## Modes

Variables lues dans `.env.local` à la racine (jamais affichées) :
`NEXT_PUBLIC_SUPABASE_URL` et `SUPABASE_SECRET_KEY`. Les modes `--fixtures` ne les
lisent pas.

| Commande | Effet |
|---|---|
| `python scripts/cutout/cutout.py --dry-run` | Liste `card_id stage image_url` des stades en attente (image présente, détourage absent). N'écrit rien. |
| `python scripts/cutout/cutout.py --fixtures DIR --out DIR` | Aucune base : détoure chaque image du dossier, écrit `{nom}-cutout.webp` et `{nom}-magenta.png`. |
| `python scripts/cutout/cutout.py --preview DIR` | Comme le lot réel (lit la base, télécharge les images) mais écrit cutouts et composites magenta dans `DIR`, sans rien uploader ni écrire en base. |
| `python scripts/cutout/cutout.py` | Lot réel : upload dans `card-art`, puis `PATCH` de `cutout_url_<stade>`. |
| `python scripts/cutout/cutout.py --upload-from DIR --accept FICHIER` | Uploade **seulement** les stades validés d'un aperçu (`FICHIER` : une ligne `card_id stade`, `#` pour commenter), sans recalcul. L'URL d'illustration vient du `manifest.json` écrit par `--preview` : si l'illustration a changé depuis l'aperçu, le stade est « périmé » et rien n'est écrit. |

Options : `--card ID`, `--stage base|nv1|nv2`, `--limit N`, `--force` (retraite aussi
les stades déjà détourés), `--alpha-low 0.2`, `--alpha-high 0.8`.

Le mode réel fait la mise à jour **conditionnellement** : le `PATCH` filtre sur
`image_url_<stade>` inchangé depuis la lecture. Si une illustration est régénérée
pendant le lot, la réponse est vide : le stade est noté « périmé » dans le rapport
et l'ancien détourage n'est jamais écrit. Il suffit de relancer le lot.

Chaque lot (réel ou aperçu) écrit un rapport JSON
`scripts/cutout/out/report-<AAAAMMJJ-HHMMSS>.json` : stades traités, échecs (avec
la raison), périmés. Le code de sortie est 1 s'il y a des échecs.

## Durée

Environ 2 minutes par image sur processeur (mesuré : 124 s pour la première image
sur un portable, davantage quand la machine est chargée). Prévoir de lancer
`--preview --limit 3` avant un lot complet.

## Procédure recommandée pour l'existant

BiRefNet garde parfois un sol, un socle ou fait un trou dans un membre (essai du
2026-10-16 : un bras troué et un sol noir sur 3 images). Ne pas lancer le lot réel
à l'aveugle :

1. `--preview DIR` sur tous les stades (rien n'est écrit en base) ; un aperçu interrompu se reprend avec la même commande, les stades déjà présents dans `DIR` ne sont pas recalculés (`--force` pour tout refaire) ;
2. contrôle de chaque `*-magenta.png` en taille réelle, liste des stades bons dans
   un fichier `accept.txt` ;
3. `--upload-from DIR --accept accept.txt`. Les stades refusés restent en
   illustration brute (repli RG-10).

## Contrôle visuel (obligatoire avant le lot réel)

Le contrôle se fait sur les composites `*-magenta.png` : la créature sur `#FF00FF`,
**en taille réelle**. Ouvrir les fichiers un par un, jamais une planche réduite : à
taille réduite, les liserés, les trous et les restes de sol disparaissent. Points à
regarder : franges claires ou sombres au contour, trous dans les membres fins,
ombre portée ou sol conservés, éléments du décor d'origine gardés (échelle,
treillis). Réglage : monter `--alpha-low` retire plus de voile, baisser
`--alpha-high` durcit l'intérieur.

Jeu de contrôle : les 12 illustrations de `scripts/dev-mock/fixtures/art/`.

```bash
scripts/cutout/.venv/Scripts/python scripts/cutout/cutout.py --fixtures scripts/dev-mock/fixtures/art --out scripts/cutout/out/fixtures
```

## Tests

Fonctions pures (courbe d'alpha, sélection des stades en attente, parsing de
`.env.local`), sans modèle ni réseau :

```bash
scripts/cutout/.venv/Scripts/python -m unittest discover -s scripts/cutout -p "test_*.py"
```
