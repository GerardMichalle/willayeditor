"""Figuras dibujadas en el motor de Windows: lugar, relleno, capas y datos inválidos."""

import unittest

import pymupdf as fitz
from werkzeug.exceptions import UnprocessableEntity

from app import app, paint
from tests.test_app import _page, _text

ROJO, BLANCO = (230, 60, 60), (255, 255, 255)


def _cuadro(x=100, y=100, w=80, h=60, **extra):
    line = dict(color="#e63c3c", grosor=extra.pop("grosor", 4), relleno=extra.pop("relleno", None),
                pasos=[["m", x, y], ["l", x + w, y], ["l", x + w, y + h], ["l", x, y + h], ["z"]])
    line.update(extra.pop("linea", {}))
    return dict(kind="shape", id="d1", x=x, y=y, w=w, h=h, trazos=[line], **extra)


class TestDibujo(unittest.TestCase):
    def draw(self, items, rotation=0, crop=None):
        doc = fitz.open()
        self.addCleanup(doc.close)
        page = doc.new_page(width=440, height=400)
        if crop:
            page.set_cropbox(fitz.Rect(*crop))
        page.set_rotation(rotation)
        with app.test_request_context():
            paint(page, None, _page(src=None, items=items), True)
        self.assertEqual(page.rotation, rotation)
        return page.get_pixmap(alpha=False)

    def near(self, pix, x, y, color):
        seen = pix.pixel(x, y)
        self.assertTrue(all(abs(a - b) <= 4 for a, b in zip(seen, color)), ((x, y), seen, color))

    def test_same_place_on_any_page(self):
        for rotation in (0, 90, 180, 270):
            for crop in (None, (30, 50, 420, 390)):
                with self.subTest(rotation=rotation, crop=crop):
                    pix = self.draw([_cuadro()], rotation, crop)
                    self.near(pix, 100, 130, ROJO)
                    self.near(pix, 140, 159, ROJO)
                    self.near(pix, 140, 130, BLANCO)
                    self.near(pix, 200, 130, BLANCO)

    def test_fill(self):
        self.near(self.draw([_cuadro(relleno=1, grosor=0)]), 140, 130, ROJO)
        self.near(self.draw([_cuadro(relleno=.2)]), 140, 130, tuple(255 - (255 - v) * .2 for v in ROJO))

    def test_order_with_text(self):
        def ink(pix):
            return sum(max(pix.pixel(x, y)) < 90 for x in range(100, 180) for y in range(100, 160))

        text = _text(text="MMMM", x=105, y=110, w=70, h=40, size=20)
        solid = _cuadro(relleno=1, grosor=0)
        self.assertEqual(ink(self.draw([text, solid])), 0)
        self.assertGreater(ink(self.draw([solid, text])), 100)

    def test_behind_keeps_what_was_written(self):
        first = _text(text="MMMM", x=105, y=110, w=70, h=40, size=20)
        pix = self.draw([first, _cuadro(relleno=1, grosor=0, behind=True)])
        dark = sum(max(pix.pixel(x, y)) < 90 for x in range(100, 180) for y in range(100, 160))
        self.assertGreater(dark, 100)
        self.near(pix, 103, 157, ROJO)

    def test_rejects_invalid_drawings(self):
        for line in (dict(color="rojo"), dict(grosor=float("nan")), dict(pasos=[["m", 1]]),
                     dict(pasos=[["Q", 1, 2]]), dict(pasos=[["l", 1, "2 Tr"]]), dict(relleno=7)):
            with self.subTest(line=line), self.assertRaises(UnprocessableEntity):
                self.draw([_cuadro(linea=line)])


if __name__ == "__main__":
    unittest.main()
