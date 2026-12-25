"""Imágenes giradas, recortadas, volteadas, transparentes y detrás del texto en el motor de Windows."""

import base64
import io
import unittest

import pymupdf as fitz
from PIL import Image
from werkzeug.exceptions import UnprocessableEntity

from app import app, paint
from tests.test_app import _page, _text

ROJO, VERDE, AZUL, AMARILLO = (230, 60, 60), (70, 170, 80), (70, 110, 230), (245, 200, 60)
BLANCO = (255, 255, 255)


def _foto(**extra):
    # Cuatro cuadrantes: rojo y verde arriba, azul y amarillo abajo
    im = Image.new("RGB", (80, 60))
    for i, color in enumerate((ROJO, VERDE, AZUL, AMARILLO)):
        im.paste(color, (i % 2 * 40, i // 2 * 30, i % 2 * 40 + 40, i // 2 * 30 + 30))
    raw = io.BytesIO()
    im.save(raw, "PNG")
    item = dict(kind="image", id="f1", x=100, y=100, w=80, h=60,
                data="data:image/png;base64," + base64.b64encode(raw.getvalue()).decode())
    item.update(extra)
    return item


class TestFotos(unittest.TestCase):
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

    def colors(self, pix, **points):
        for name, (x, y, color) in points.items():
            seen = pix.pixel(x, y)
            self.assertTrue(all(abs(a - b) <= 4 for a, b in zip(seen, color)), (name, seen, color))

    def test_same_place_on_any_page(self):
        for rotation in (0, 90, 180, 270):
            for crop in (None, (30, 50, 420, 390)):
                with self.subTest(rotation=rotation, crop=crop):
                    # Girada 90° sobre su esquina ocupa de x=40 a 100 y de y=100 a 180
                    pix = self.draw([_foto(angle=90)], rotation, crop)
                    self.colors(pix, rojo=(85, 120, ROJO), verde=(85, 160, VERDE), azul=(55, 120, AZUL),
                                amarillo=(55, 160, AMARILLO), fuera=(120, 120, BLANCO))

    def test_flip_and_crop(self):
        pix = self.draw([_foto(flipX=True, crop=[0, .5, 1, .5])])
        # Solo queda la mitad de abajo, estirada a todo el marco y en espejo
        self.colors(pix, izquierda=(110, 110, AMARILLO), derecha=(170, 150, AZUL), fuera=(110, 95, BLANCO))
        pix = self.draw([_foto(flipY=True)])
        self.colors(pix, arriba=(110, 110, AZUL), abajo=(170, 150, VERDE))

    def test_opacity(self):
        half = tuple(round((255 + c) / 2) for c in ROJO)
        self.colors(self.draw([_foto(opacity=.5)]), medio=(110, 110, half))

    def test_behind_keeps_text_readable(self):
        text = _text("MMMMMM", x=100, y=104, w=80, h=20, size=16, color="#000000")
        dark = lambda pix: sum(sum(pix.pixel(x, y)) < 60 for x in range(100, 180) for y in range(104, 126))
        self.assertGreater(dark(self.draw([text, _foto(behind=True)])), 100)
        self.assertEqual(dark(self.draw([text, _foto()])), 0)
        self.assertGreater(dark(self.draw([_foto(), text])), 100)
        # Sobre el papel conserva su color
        self.colors(self.draw([_foto(behind=True)]), rojo=(110, 110, ROJO), verde=(170, 110, VERDE))

    def test_plain_image_is_untouched(self):
        self.colors(self.draw([_foto()]), rojo=(110, 110, ROJO), amarillo=(170, 150, AMARILLO))

    def test_rejects_bad_values(self):
        for bad in (dict(opacity=3, behind=True), dict(crop=[0, 0, 0, 1]), dict(crop=[0, 1]), dict(angle="x")):
            with self.subTest(bad=bad), self.assertRaises(UnprocessableEntity):
                self.draw([_foto(**bad)])


if __name__ == "__main__":
    unittest.main()
