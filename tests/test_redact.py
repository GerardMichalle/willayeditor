import io
import unittest

import pymupdf as fitz
from PIL import Image

from pdf_tools import process


def sample(rotation=0):
    """Dos páginas con datos personales, una imagen roja y metadatos."""
    red = Image.new("RGB", (200, 100), (230, 20, 20))
    stream = io.BytesIO()
    red.save(stream, "PNG")
    with fitz.open() as doc:
        p = doc.new_page(width=400, height=300)
        p.insert_text((40, 60), "Cliente: Marta Ruiz  DNI 12345678", fontsize=12)
        p.insert_text((40, 90), "Correo marta.ruiz@correo.pe  Cel 987 654 321", fontsize=12)
        p.insert_text((40, 120), "RUC 20555666777  Pedido 9876543", fontsize=12)
        p.insert_image(fitz.Rect(40, 150, 240, 250), stream=stream.getvalue())
        if rotation:
            p.set_rotation(rotation)
        q = doc.new_page(width=400, height=300)
        q.insert_text((40, 60), "Documento CONFIDENCIAL de Marta", fontsize=12)
        q.insert_text((40, 90), "Hijo: DNI 87654321", fontsize=12)
        doc.set_metadata({"title": "Ficha de Marta Ruiz", "author": "Secretaría"})
        return doc.tobytes()


def text(data, page=0):
    with fitz.open("pdf", data) as doc:
        return " ".join(doc[page].get_text().split())


class TestRedaction(unittest.TestCase):
    def test_area_removes_text_pixels_and_metadata(self):
        data = sample()
        report = {}
        # Cubre el DNI de la primera línea y la mitad izquierda de la imagen.
        with fitz.open("pdf", data) as doc:
            dni = doc[0].search_for("12345678")[0]
        areas = [{"page": 0, "x": dni.x0 - 1, "y": dni.y0 - 1, "w": dni.width + 2, "h": dni.height + 2},
                 {"page": 0, "x": 40, "y": 150, "w": 100, "h": 100}]
        out = process(data, "redact", {"areas": areas}, report=report)
        self.assertEqual(report["redacted"], 2)
        body = text(out)
        self.assertNotIn("12345678", body)
        self.assertIn("Cliente: Marta Ruiz", body)
        self.assertIn("marta.ruiz@correo.pe", body)
        with fitz.open("pdf", out) as doc:
            self.assertEqual(doc.page_count, 2)
            self.assertFalse(doc.metadata.get("title"))
            self.assertFalse(doc.metadata.get("author"))
            pix = doc[0].get_pixmap(dpi=72)
            self.assertEqual(pix.pixel(80, 200)[:3], (0, 0, 0))  # bajo el recuadro: negro
            self.assertGreater(pix.pixel(200, 200)[0], 200)  # fuera del recuadro: sigue rojo
        # Las páginas no tocadas no cambian de contenido.
        self.assertEqual(text(out, 1), text(data, 1))

    def test_secret_is_not_left_anywhere_in_the_file(self):
        out = process(sample(), "redact", {"presets": ["dni", "correo"]})
        with fitz.open("pdf", out) as doc:
            streams = b"".join((doc.xref_stream(x) or b"") for x in range(1, doc.xref_length())
                               if doc.xref_is_stream(x))
        for secret in (b"12345678", b"87654321", b"marta.ruiz"):
            self.assertNotIn(secret, streams)
            self.assertNotIn(secret, out)

    def test_presets_find_personal_data_on_every_page(self):
        report = {}
        out = process(sample(), "redact", {"presets": ["dni", "correo", "telefono", "ruc"]}, report=report)
        self.assertEqual(report["redacted"], 5)  # 4 en la página 1 y 1 en la 2
        first, second = text(out), text(out, 1)
        for gone in ("12345678", "marta.ruiz@correo.pe", "987 654 321", "20555666777"):
            self.assertNotIn(gone, first)
        self.assertNotIn("87654321", second)
        # Un número de 7 cifras no es un DNI: se conserva.
        self.assertIn("9876543", first)
        # Solo con DNI, el celular de 9 cifras tampoco se toca.
        only = text(process(sample(), "redact", {"presets": ["dni"]}))
        self.assertIn("987 654 321", only)
        self.assertNotIn("12345678", only)

    def test_terms_ignore_case_and_extra_spaces(self):
        out = process(sample(), "redact", {"terms": ["  confidencial ", "marta   ruiz"]})
        self.assertNotIn("CONFIDENCIAL", text(out, 1))
        self.assertNotIn("Marta Ruiz", text(out))
        self.assertIn("Documento", text(out, 1))

    def test_area_on_rotated_page_uses_the_visible_orientation(self):
        for rotation in (90, 180, 270):
            with self.subTest(rotation=rotation):
                data = sample(rotation)
                with fitz.open("pdf", data) as doc:
                    hit = doc[0].search_for("12345678")[0]
                    shown = hit * doc[0].rotation_matrix  # donde se ve en pantalla
                area = {"page": 0, "x": shown.x0, "y": shown.y0, "w": shown.width, "h": shown.height}
                out = process(data, "redact", {"areas": [area]})
                body = text(out)
                self.assertNotIn("12345678", body)
                self.assertIn("marta.ruiz@correo.pe", body)

    def test_comments_and_fields_under_the_area_are_removed(self):
        with fitz.open("pdf", sample()) as doc:
            page = doc[0]
            page.add_text_annot((210, 50), "El DNI es 12345678")
            field = fitz.Widget()
            field.field_name = "Documento"
            field.field_type = fitz.PDF_WIDGET_TYPE_TEXT
            field.field_value = "12345678"
            field.rect = fitz.Rect(200, 40, 330, 62)
            page.add_widget(field)
            other = fitz.Widget()
            other.field_name = "Aparte"
            other.field_type = fitz.PDF_WIDGET_TYPE_TEXT
            other.rect = fitz.Rect(40, 270, 200, 290)
            page.add_widget(other)
            data = doc.tobytes()
        out = process(data, "redact", {"areas": [{"page": 0, "x": 190, "y": 35, "w": 170, "h": 35}]})
        with fitz.open("pdf", out) as doc:
            names = [w.field_name for w in doc[0].widgets()]
            self.assertEqual(names, ["Aparte"])
            self.assertEqual([a.type[0] for a in doc[0].annots()], [])

    def test_nothing_to_redact_returns_the_same_document(self):
        data = sample()
        report = {}
        self.assertEqual(process(data, "redact", {"terms": ["no aparece"]}, report=report), data)
        self.assertEqual(report["redacted"], 0)
        self.assertEqual(process(data, "redact", {}), data)

    def test_encrypted_document_keeps_its_protection(self):
        protected = process(sample(), "protect", {"password": "clave"})
        out = process(protected, "redact", {"presets": ["dni"]}, password="clave")
        with fitz.open("pdf", out) as doc:
            self.assertTrue(doc.needs_pass)
            self.assertTrue(doc.authenticate("clave"))
            self.assertNotIn("12345678", doc[0].get_text())

    def test_request_is_validated(self):
        data = sample()
        bad = [
            {"areas": [{"page": 5, "x": 0, "y": 0, "w": 10, "h": 10}]},
            {"areas": [{"page": 0, "x": 0, "y": 0, "w": -4, "h": 10}]},
            {"areas": [{"page": 0, "x": "0", "y": 0, "w": 4, "h": 10}]},
            {"areas": "todo"},
            {"presets": ["pasaporte"]},
            {"terms": [3]},
            {"terms": ["a" * 201]},
            {"terms": ["x"] * 61},
            {"areas": [{"page": 0, "x": 0, "y": 0, "w": 1, "h": 1}] * 501},
        ]
        for options in bad:
            with self.subTest(options=str(options)[:60]), self.assertRaises(ValueError):
                process(data, "redact", options)


if __name__ == "__main__":
    unittest.main()
