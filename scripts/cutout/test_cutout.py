"""Tests des fonctions pures de cutout.py (sans modèle ni réseau).

    scripts/cutout/.venv/Scripts/python -m unittest discover -s scripts/cutout -p "test_*.py"
    scripts/cutout/.venv/Scripts/python -m pytest scripts/cutout/test_cutout.py
"""

import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

from cutout import alpha_curve, manifest_key, parse_accept_list, parse_env, pending_stages, public_url  # noqa: E402


class AlphaCurveTest(unittest.TestCase):
    def test_bornes_et_milieu(self):
        self.assertEqual(float(alpha_curve(0.1, 0.2, 0.8)), 0.0)
        self.assertEqual(float(alpha_curve(0.9, 0.2, 0.8)), 1.0)
        self.assertAlmostEqual(float(alpha_curve(0.5, 0.2, 0.8)), 0.5)

    def test_bornes_exactes(self):
        self.assertEqual(float(alpha_curve(0.2, 0.2, 0.8)), 0.0)
        self.assertEqual(float(alpha_curve(0.8, 0.2, 0.8)), 1.0)

    def test_supprime_les_voiles_residuels(self):
        veil = np.array([0.02, 0.05, 0.15, 0.19])
        self.assertTrue(np.all(alpha_curve(veil, 0.2, 0.8) == 0.0))

    def test_monotone(self):
        values = alpha_curve(np.linspace(0, 1, 101), 0.2, 0.8)
        self.assertTrue(np.all(np.diff(values) >= 0))

    def test_bornes_invalides(self):
        with self.assertRaises(ValueError):
            alpha_curve(0.5, 0.8, 0.2)


def card(card_id, **fields):
    base = {"id": card_id}
    for stage in ("base", "nv1", "nv2"):
        base[f"image_url_{stage}"] = None
        base[f"cutout_url_{stage}"] = None
    base.update(fields)
    return base


class PendingStagesTest(unittest.TestCase):
    def test_retient_image_sans_detourage(self):
        cards = [card("c1", image_url_nv1="https://cdn/c1/nv1.jpg")]
        self.assertEqual(
            [(p.card_id, p.stage) for p in pending_stages(cards)],
            [("c1", "nv1")],
        )

    def test_ignore_un_stade_sans_image(self):
        cards = [card("c1", cutout_url_nv2="https://cdn/c1/nv2-cutout.webp")]
        self.assertEqual(pending_stages(cards), [])

    def test_ignore_un_stade_deja_detoure(self):
        cards = [card("c1", image_url_base="https://cdn/b.jpg", cutout_url_base="https://cdn/b-cutout.webp")]
        self.assertEqual(pending_stages(cards), [])

    def test_force_retient_tout_ce_qui_a_une_image(self):
        cards = [
            card("c1", image_url_base="https://cdn/b.jpg", cutout_url_base="https://cdn/b-cutout.webp"),
            card("c2", image_url_nv1="https://cdn/n.jpg"),
        ]
        got = [(p.card_id, p.stage) for p in pending_stages(cards, force=True)]
        self.assertEqual(got, [("c1", "base"), ("c2", "nv1")])

    def test_filtres_carte_et_stade(self):
        cards = [
            card("c1", image_url_base="https://cdn/1b.jpg", image_url_nv1="https://cdn/1n.jpg"),
            card("c2", image_url_base="https://cdn/2b.jpg"),
        ]
        self.assertEqual([(p.card_id, p.stage) for p in pending_stages(cards, card_id="c1", stage="nv1")], [("c1", "nv1")])
        self.assertEqual([(p.card_id, p.stage) for p in pending_stages(cards, stage="base")], [("c1", "base"), ("c2", "base")])

    def test_garde_l_url_lue_pour_la_mise_a_jour_conditionnelle(self):
        cards = [card("c1", image_url_base="https://cdn/c1/base.jpg?v=42")]
        self.assertEqual(pending_stages(cards)[0].image_url, "https://cdn/c1/base.jpg?v=42")


class HelpersTest(unittest.TestCase):
    def test_parse_env(self):
        text = '# commentaire\nA=1\nB="deux"\n\nC=\'trois\'\nD=a=b\nsans_egal\n'
        self.assertEqual(parse_env(text), {"A": "1", "B": "deux", "C": "trois", "D": "a=b"})

    def test_public_url(self):
        self.assertEqual(
            public_url("https://x.supabase.co", "c1", "nv1", 7),
            "https://x.supabase.co/storage/v1/object/public/card-art/c1/nv1-cutout.webp?v=7",
        )


class AcceptListTest(unittest.TestCase):
    def test_formats_commentaires_doublons(self):
        text = """
# validés après contrôle magenta
abc base
abc/nv1   # socle gardé, acceptable
abc base
def nv3
ghi
xyz nv2
"""
        self.assertEqual(parse_accept_list(text), [("abc", "base"), ("abc", "nv1"), ("xyz", "nv2")])

    def test_cle_de_manifeste(self):
        self.assertEqual(manifest_key("abc", "nv1"), "abc-nv1")


if __name__ == "__main__":
    unittest.main()
