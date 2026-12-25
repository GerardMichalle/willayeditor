"""Imágenes repetidas en todas las páginas: viajan una vez, se guardan una vez y se ven en todas."""

import base64
import io
import unittest

import pymupdf as fitz
from PIL import Image
from werkzeug.exceptions import UnprocessableEntity

from app import app, documents, export_pdf, register_pdf, shared_images
from tests.test_app import _page

ROJO, AZUL = (220, 30, 30), (30, 60, 200)


def _data(color, side=120):
    # Con algo de ruido para que no se comprima a nada
    im = Image.effect_noise((side, side), 90).convert("RGB")
    im.paste(color, (side // 4, side // 4, side * 3 // 4, side * 3 // 4))
    raw = io.BytesIO()
    im.save(raw, "PNG")
    return "data:image/png;base64," + base64.b64encode(raw.getvalue()).decode()


def _image(data, **extra):
    return dict(dict(kind="image", id="f", x=50, y=50, w=80, h=80, data=data), **extra)


class TestAvanzadas(unittest.TestCase):
    def setUp(self):
        context = app.test_request_context()
        context.push()
        self.addCleanup(context.pop)

    def export(self, items, pages=6):
        source = fitz.open()
        for _ in range(pages):
            source.new_page(width=300, height=300)
        key = register_pdf(source.tobytes(), "x.pdf", "")["key"]
        self.addCleanup(documents.pop, key, None)
        specs = [_page(src=n, items=items(n)) for n in range(pages)]
        data = export_pdf(documents[key], specs)
        doc = fitz.open("pdf", data)
        self.addCleanup(doc.close)
        return doc, data

    def test_references(self):
        a, b = _data(ROJO), _data(AZUL)
        specs = [dict(items=[_image(a), _image(b)]), dict(items=[_image("#1"), dict(kind="text")]), dict(items=[_image("#0")]), {}]
        shared_images(specs)
        self.assertEqual([i.get("data") for s in specs for i in s.get("items", [])], [a, b, b, None, a])
        for bad in ("#0", "#7", "#", "#-1", "#x"):
            with self.subTest(bad=bad), self.assertRaises(UnprocessableEntity):
                shared_images([dict(items=[_image(bad)])])

    def test_saved_once(self):
        logo = _data(ROJO)
        one, small = self.export(lambda n: [_image(logo)] if n == 0 else [])
        for extra in ({}, dict(angle=20, opacity=.7), dict(behind=True)):
            with self.subTest(extra=extra):
                doc, data = self.export(lambda n: [_image(logo if n == 0 else "#0", **extra)])
                self.assertEqual(len({image[0] for page in doc for image in page.get_images()}), 1)
                self.assertLess(len(data), len(small) + 6000)
                for page in doc:
                    red, _, blue = page.get_pixmap(alpha=False).pixel(90 if not extra.get("angle") else 75, 90)
                    self.assertGreater(red, blue + 100)

    def test_long_document(self):
        # Más de 40 páginas se guardan con la limpieza ligera: mismo contenido y una sola imagen
        logo = _data(AZUL)
        doc, _ = self.export(lambda n: [_image(logo if n == 0 else "#0")], pages=45)
        self.assertEqual(len(doc), 45)
        self.assertEqual(len({image[0] for page in doc for image in page.get_images()}), 1)
        self.assertGreater(doc[44].get_pixmap(alpha=False).pixel(90, 90)[2], 180)


if __name__ == "__main__":
    unittest.main()
