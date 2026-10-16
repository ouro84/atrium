#!/usr/bin/env python
"""Lot de détourage local (issue #188) : BiRefNet (rembg, birefnet-general-lite).

Détoure les illustrations de cartes qui n'ont pas de `cutout_url_<stade>`
(cartes d'avant #188, échecs de la clé chroma de lib/chroma-key.ts) et uploade
un WebP avec alpha dans le bucket `card-art`. A lancer EN LOCAL uniquement,
jamais dans Vercel ni en CI. Voir README.md.

    python scripts/cutout/cutout.py --dry-run
    python scripts/cutout/cutout.py --preview scripts/cutout/out/preview --limit 3
    python scripts/cutout/cutout.py --fixtures scripts/dev-mock/fixtures/art --out scripts/cutout/out/fixtures
    python scripts/cutout/cutout.py            # lot réel : écrit en base et dans Storage

Variables lues dans .env.local (jamais affichées) : NEXT_PUBLIC_SUPABASE_URL,
SUPABASE_SECRET_KEY.
"""

from __future__ import annotations

import argparse
import io
import json
import os
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Iterable, NamedTuple

import truststore

# Magasin de certificats du système (Windows : Schannel) au lieu de celui de
# certifi : derrière un proxy ou un antivirus qui réécrit les certificats, les
# appels Supabase échouaient avec CERTIFICATE_VERIFY_FAILED (constaté le 2026-10-16).
truststore.inject_into_ssl()

import numpy as np

STAGES = ("base", "nv1", "nv2")
MODEL_NAME = "birefnet-general-lite"
BUCKET = "card-art"
DEFAULT_ALPHA_LOW = 0.2
DEFAULT_ALPHA_HIGH = 0.8
MAGENTA = (255, 0, 255, 255)
IMAGE_EXTENSIONS = (".webp", ".png", ".jpg", ".jpeg")
HTTP_TIMEOUT_S = 60
PAGE_SIZE = 1000

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = Path(__file__).resolve().parent / "out"


# --- Fonctions pures (testées sans modèle ni réseau) -------------------------


def alpha_curve(values, low: float = DEFAULT_ALPHA_LOW, high: float = DEFAULT_ALPHA_HIGH):
    """Courbe d'alpha : 0 sous `low`, 1 au-dessus de `high`, smoothstep entre.

    Supprime les voiles résiduels du masque BiRefNet (valeurs faibles non nulles)
    et durcit l'intérieur du sujet. `values` dans [0, 1], scalaire ou tableau.
    """
    if not 0 <= low < high <= 1:
        raise ValueError("alpha-low / alpha-high : 0 <= low < high <= 1 attendu")
    arr = np.asarray(values, dtype=np.float64)
    t = np.clip((arr - low) / (high - low), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


class PendingStage(NamedTuple):
    card_id: str
    stage: str
    image_url: str


def pending_stages(
    cards: Iterable[dict],
    force: bool = False,
    stage: str | None = None,
    card_id: str | None = None,
) -> list[PendingStage]:
    """Stades à détourer : image présente et détourage absent (ou `force`)."""
    pending: list[PendingStage] = []
    for card in cards:
        if card_id is not None and card.get("id") != card_id:
            continue
        for s in STAGES:
            if stage is not None and s != stage:
                continue
            image_url = card.get(f"image_url_{s}")
            if not image_url:
                continue
            if card.get(f"cutout_url_{s}") and not force:
                continue
            pending.append(PendingStage(card["id"], s, image_url))
    return pending


MANIFEST_NAME = "manifest.json"


def parse_accept_list(text: str) -> list[tuple[str, str]]:
    """Lignes « <card_id> <stade> » ou « <card_id>/<stade> » ; # = commentaire.

    Ignore les lignes vides et les stades inconnus ; sans doublon, ordre conservé.
    """
    seen: set[tuple[str, str]] = set()
    out: list[tuple[str, str]] = []
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        parts = line.replace("/", " ").split()
        if len(parts) < 2 or parts[1] not in STAGES:
            continue
        key = (parts[0], parts[1])
        if key not in seen:
            seen.add(key)
            out.append(key)
    return out


def manifest_key(card_id: str, stage: str) -> str:
    return f"{card_id}-{stage}"


def parse_env(text: str) -> dict[str, str]:
    """Parse simple `KEY=VALUE` (commentaires `#`, guillemets optionnels)."""
    env: dict[str, str] = {}
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        env[key.strip()] = value
    return env


def public_url(base_url: str, card_id: str, stage: str, version: int) -> str:
    return f"{base_url}/storage/v1/object/public/{BUCKET}/{card_id}/{stage}-cutout.webp?v={version}"


# --- Image (modèle chargé à la demande) --------------------------------------


def load_session():
    from rembg import new_session  # import tardif : les tests purs n'en ont pas besoin

    return new_session(MODEL_NAME)


def cutout_image(session, image, alpha_low: float, alpha_high: float):
    """Retourne l'image RGBA détourée (même taille que l'entrée)."""
    from rembg import remove

    rgb = image.convert("RGB")
    mask = remove(rgb, session=session, only_mask=True)
    alpha = alpha_curve(np.asarray(mask.convert("L"), dtype=np.float64) / 255.0, alpha_low, alpha_high)
    rgba = np.dstack([np.asarray(rgb, dtype=np.uint8), np.round(alpha * 255).astype(np.uint8)])
    from PIL import Image

    return Image.fromarray(rgba, "RGBA")


def magenta_composite(rgba):
    """Composite sur #FF00FF, taille réelle : le contrôle visuel qui compte."""
    from PIL import Image

    background = Image.new("RGBA", rgba.size, MAGENTA)
    return Image.alpha_composite(background, rgba)


def webp_bytes(rgba) -> bytes:
    buffer = io.BytesIO()
    rgba.save(buffer, format="WEBP", quality=90)
    return buffer.getvalue()


# --- Supabase (REST, clé service : contourne RLS) ----------------------------


class Supabase:
    def __init__(self, base_url: str, service_key: str):
        import requests

        self.base_url = base_url.rstrip("/")
        self.http = requests.Session()
        self.http.headers.update({"apikey": service_key, "Authorization": f"Bearer {service_key}"})

    def fetch_cards(self) -> list[dict]:
        columns = ",".join(
            ["id", "type"]
            + [f"image_url_{s}" for s in STAGES]
            + [f"cutout_url_{s}" for s in STAGES]
        )
        cards: list[dict] = []
        offset = 0
        while True:
            res = self.http.get(
                f"{self.base_url}/rest/v1/cards",
                params={"select": columns, "order": "id", "limit": PAGE_SIZE, "offset": offset},
                timeout=HTTP_TIMEOUT_S,
            )
            res.raise_for_status()
            page = res.json()
            cards.extend(page)
            if len(page) < PAGE_SIZE:
                return cards
            offset += PAGE_SIZE

    def upload_cutout(self, card_id: str, stage: str, data: bytes) -> None:
        res = self.http.post(
            f"{self.base_url}/storage/v1/object/{BUCKET}/{card_id}/{stage}-cutout.webp",
            data=data,
            headers={"Content-Type": "image/webp", "x-upsert": "true"},
            timeout=HTTP_TIMEOUT_S,
        )
        res.raise_for_status()

    def set_cutout_url(self, card_id: str, stage: str, image_url: str, cutout_url: str) -> bool:
        """Mise à jour CONDITIONNELLE : seulement si image_url_<stade> n'a pas changé.

        Si une illustration est régénérée pendant le lot, l'ancien détourage ne
        doit pas être écrit. La valeur du filtre contient `?`, `:` et `/` :
        elle passe par `params=` pour être encodée. Retourne False si la ligne
        n'existe plus ou si l'illustration a changé (stade périmé).
        """
        res = self.http.patch(
            f"{self.base_url}/rest/v1/cards",
            params={"id": f"eq.{card_id}", f"image_url_{stage}": f"eq.{image_url}"},
            json={f"cutout_url_{stage}": cutout_url},
            headers={"Prefer": "return=representation"},
            timeout=HTTP_TIMEOUT_S,
        )
        res.raise_for_status()
        return len(res.json()) > 0


def download_image(image_url: str):
    import requests
    from PIL import Image

    res = requests.get(image_url, timeout=HTTP_TIMEOUT_S)
    res.raise_for_status()
    return Image.open(io.BytesIO(res.content))


# --- Modes -------------------------------------------------------------------


def run_fixtures(args, session) -> int:
    source = Path(args.fixtures)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    from PIL import Image

    files = sorted(p for p in source.iterdir() if p.suffix.lower() in IMAGE_EXTENSIONS)
    if args.limit:
        files = files[: args.limit]
    print(f"{len(files)} image(s) dans {source}")
    for path in files:
        started = time.monotonic()
        rgba = cutout_image(session, Image.open(path), args.alpha_low, args.alpha_high)
        (out / f"{path.stem}-cutout.webp").write_bytes(webp_bytes(rgba))
        magenta_composite(rgba).convert("RGB").save(out / f"{path.stem}-magenta.png")
        print(f"ok {path.name} ({time.monotonic() - started:.1f} s)")
    print(f"Contrôle visuel : ouvrir les *-magenta.png de {out} en taille réelle.")
    return 0


def load_credentials() -> tuple[str, str]:
    env_path = ROOT / ".env.local"
    env = parse_env(env_path.read_text(encoding="utf-8")) if env_path.exists() else {}
    url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or env.get("NEXT_PUBLIC_SUPABASE_URL")
    key = os.environ.get("SUPABASE_SECRET_KEY") or env.get("SUPABASE_SECRET_KEY")
    if not url or not key:
        sys.exit("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY manquants (.env.local à la racine du dépôt)")
    return url, key


def write_report(report: dict) -> Path:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f"report-{datetime.now().strftime('%Y%m%d-%H%M%S')}.json"
    path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    return path


def run_database(args) -> int:
    url, key = load_credentials()
    db = Supabase(url, key)
    pending = pending_stages(db.fetch_cards(), force=args.force, stage=args.stage, card_id=args.card)
    if args.limit:
        pending = pending[: args.limit]

    if args.dry_run:
        print(f"{len(pending)} stade(s) en attente")
        for p in pending:
            print(f"{p.card_id} {p.stage} {p.image_url}")
        return 0

    preview = Path(args.preview) if args.preview else None
    if preview:
        preview.mkdir(parents=True, exist_ok=True)
    print(f"{len(pending)} stade(s) à traiter{' (aperçu : rien n’est uploadé)' if preview else ''}")
    if not pending:
        return 0

    session = load_session()
    report: dict = {"processed": [], "failed": [], "stale": []}
    manifest: dict[str, str] = {}
    if preview and (preview / MANIFEST_NAME).exists():
        manifest = json.loads((preview / MANIFEST_NAME).read_text(encoding="utf-8"))
    skipped = 0
    for p in pending:
        label = f"{p.card_id}/{p.stage}"
        # Reprise d'un aperçu interrompu : un stade déjà détouré dans DIR n'est pas
        # recalculé (environ 2 min par image). Son URL va quand même au manifeste.
        if preview and not args.force and (preview / f"{p.card_id}-{p.stage}-cutout.webp").exists():
            manifest.setdefault(manifest_key(p.card_id, p.stage), p.image_url)
            skipped += 1
            continue
        started = time.monotonic()
        try:
            rgba = cutout_image(session, download_image(p.image_url), args.alpha_low, args.alpha_high)
            data = webp_bytes(rgba)
            if preview:
                (preview / f"{p.card_id}-{p.stage}-cutout.webp").write_bytes(data)
                magenta_composite(rgba).convert("RGB").save(preview / f"{p.card_id}-{p.stage}-magenta.png")
                # URL de l'illustration détourée : `--upload-from` s'en sert pour la mise à
                # jour conditionnelle (un détourage d'une illustration régénérée depuis
                # l'aperçu n'est jamais écrit).
                manifest[manifest_key(p.card_id, p.stage)] = p.image_url
                (preview / MANIFEST_NAME).write_text(json.dumps(manifest, indent=2), encoding="utf-8")
                report["processed"].append(label)
            else:
                db.upload_cutout(p.card_id, p.stage, data)
                cutout_url = public_url(url.rstrip("/"), p.card_id, p.stage, int(time.time() * 1000))
                if db.set_cutout_url(p.card_id, p.stage, p.image_url, cutout_url):
                    report["processed"].append(label)
                else:
                    report["stale"].append(label)
                    print(f"périmé {label} : l'illustration a changé pendant le lot")
                    continue
            print(f"ok {label} ({time.monotonic() - started:.1f} s)")
        except Exception as err:  # noqa: BLE001 — chaque échec est consigné dans le rapport
            report["failed"].append({"stage": label, "reason": f"{type(err).__name__}: {err}"})
            print(f"ÉCHEC {label} : {type(err).__name__}: {err}", file=sys.stderr)

    if preview:
        (preview / MANIFEST_NAME).write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        if skipped:
            print(f"{skipped} stade(s) déjà présent(s) dans l'aperçu, non recalculé(s)")
    path = write_report(report)
    print(
        f"{len(report['processed'])} traité(s), {len(report['failed'])} échec(s), "
        f"{len(report['stale'])} périmé(s). Rapport : {path}"
    )
    return 1 if report["failed"] else 0


def run_upload_from(args) -> int:
    """Uploade seulement les détourages validés d'un aperçu, sans recalcul.

    `--accept` liste les stades retenus après contrôle magenta ; l'URL
    d'illustration vient du manifeste de l'aperçu (mise à jour conditionnelle).
    """
    url, key = load_credentials()
    db = Supabase(url, key)
    src = Path(args.upload_from)
    manifest = json.loads((src / MANIFEST_NAME).read_text(encoding="utf-8"))
    accepted = parse_accept_list(Path(args.accept).read_text(encoding="utf-8"))
    print(f"{len(accepted)} stade(s) validé(s) à uploader depuis {src}")
    report: dict = {"processed": [], "failed": [], "stale": []}
    for card_id, stage in accepted:
        label = f"{card_id}/{stage}"
        try:
            image_url = manifest.get(manifest_key(card_id, stage))
            if not image_url:
                raise LookupError("absent du manifeste de l'aperçu")
            data = (src / f"{card_id}-{stage}-cutout.webp").read_bytes()
            db.upload_cutout(card_id, stage, data)
            cutout_url = public_url(url.rstrip("/"), card_id, stage, int(time.time() * 1000))
            if db.set_cutout_url(card_id, stage, image_url, cutout_url):
                report["processed"].append(label)
                print(f"ok {label}")
            else:
                report["stale"].append(label)
                print(f"périmé {label} : l'illustration a changé depuis l'aperçu")
        except Exception as err:  # noqa: BLE001 — chaque échec est consigné dans le rapport
            report["failed"].append({"stage": label, "reason": f"{type(err).__name__}: {err}"})
            print(f"ÉCHEC {label} : {type(err).__name__}: {err}", file=sys.stderr)
    path = write_report(report)
    print(
        f"{len(report['processed'])} uploadé(s), {len(report['failed'])} échec(s), "
        f"{len(report['stale'])} périmé(s). Rapport : {path}"
    )
    return 1 if report["failed"] else 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Détourage BiRefNet local des illustrations de cartes (#188)")
    parser.add_argument("--dry-run", action="store_true", help="liste les stades en attente, n'écrit rien")
    parser.add_argument("--preview", metavar="DIR", help="détoure sans rien uploader, écrit cutouts et composites magenta dans DIR")
    parser.add_argument("--fixtures", metavar="DIR", help="détoure les images d'un dossier, sans base (avec --out)")
    parser.add_argument("--out", metavar="DIR", help="dossier de sortie du mode --fixtures")
    parser.add_argument("--card", metavar="ID", help="une seule carte")
    parser.add_argument("--stage", choices=STAGES, help="un seul stade")
    parser.add_argument("--limit", type=int, default=0, metavar="N", help="au plus N stades / images")
    parser.add_argument("--force", action="store_true", help="retraite aussi les stades déjà détourés")
    parser.add_argument("--alpha-low", type=float, default=DEFAULT_ALPHA_LOW)
    parser.add_argument("--alpha-high", type=float, default=DEFAULT_ALPHA_HIGH)
    parser.add_argument("--upload-from", metavar="DIR", help="uploade les détourages validés d'un aperçu (avec --accept), sans recalcul")
    parser.add_argument("--accept", metavar="FILE", help="liste des stades validés : une ligne « card_id stade » par stade")
    return parser


def main(argv: list[str] | None = None) -> int:
    # Sortie ligne à ligne même redirigée vers un fichier (suivi d'un lot long).
    sys.stdout.reconfigure(line_buffering=True)
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.fixtures:
        if not args.out:
            parser.error("--fixtures demande --out")
        return run_fixtures(args, load_session())
    if args.upload_from:
        if not args.accept:
            parser.error("--upload-from demande --accept")
        return run_upload_from(args)
    return run_database(args)


if __name__ == "__main__":
    sys.exit(main())
