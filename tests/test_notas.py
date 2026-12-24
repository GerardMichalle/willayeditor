"""Notas adhesivas: el papel tapa lo de abajo, su texto queda encima y sigue siendo texto."""

import unittest

import pymupdf as fitz

from app import app, paint
from tests.test_app import _page, _text


def _note(**extra):
    item = dict(kind="note", id="n1", x=20, y=150, w=200, h=80, color="#ffd3de")
    item.update(extra)
    return item


def _pixel(page, x, y):
    pix = page.get_pixmap(alpha=False)
    return pix.pixel(int(x), int(y))


class TestNotas(unittest.TestCase):
    def draw(self, items, rotation=0):
        doc = fitz.open()
        self.addCleanup(doc.close)
        page = doc.new_page(width=440, height=300)
        page.set_rotation(rotation)
        spec = _page(src=None, items=items)
        with app.test_request_context():
            paint(page, None, spec, True)
        return page

    def test_covers_earlier_text_and_keeps_its_own(self):
        below = _text("MMMMMMMMMM", x=30, y=180, w=180, h=20, color="#000000")
        own = _text("Llamar", x=30, y=160, w=180, h=18, size=12)
        page = self.draw([below, _note(), own])
        dark = [x for x in range(30, 200) if sum(_pixel(page, x, 190)) < 300]
        self.assertEqual(dark, [])
        self.assertIn("Llamar", page.get_text())
        self.assertEqual(_pixel(page, 150, 215), (255, 211, 222))

    def test_folded_corner(self):
        page = self.draw([_note()])
        self.assertEqual(_pixel(page, 218, 228), (255, 255, 255))
        fold = _pixel(page, 210, 220)
        self.assertTrue(all(a < b for a, b in zip(fold, (255, 211, 222))), fold)

    def test_rotated_page(self):
        page = self.draw([_note()], rotation=90)
        self.assertEqual(_pixel(page, 60, 180), (255, 211, 222))

    def test_rejects_bad_color(self):
        from werkzeug.exceptions import UnprocessableEntity
        with self.assertRaises(UnprocessableEntity):
            self.draw([_note(color="red")])


if __name__ == "__main__":
    unittest.main()
