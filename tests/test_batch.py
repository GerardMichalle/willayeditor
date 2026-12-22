import io
import unittest
import zipfile

import pymupdf as fitz

from pdf_tools import process


def plantilla(rotation=0):
    """Constancia con un campo de texto, una casilla y una lista desplegable."""
    with fitz.open() as doc:
        page = doc.new_page(width=400, height=300)
        page.insert_text((30, 40), "Constancia", fontsize=14)
        for name, kind, rect, value in (
            ("alumno", fitz.PDF_WIDGET_TYPE_TEXT, (30, 60, 250, 80), ""),
            ("beca", fitz.PDF_WIDGET_TYPE_CHECKBOX, (30, 100, 50, 120), "Off"),
            ("turno", fitz.PDF_WIDGET_TYPE_COMBOBOX, (30, 140, 200, 160), ""),
        ):
            widget = fitz.Widget()
            widget.field_name, widget.field_type = name, kind
            widget.rect, widget.field_value = fitz.Rect(*rect), value
            if name == "turno":
                widget.choice_values = ["Mañana", "Tarde"]
            page.add_widget(widget)
        if rotation:
            page.set_rotation(rotation)
        return doc.tobytes()


def valores(data):
    with fitz.open("pdf", data) as doc:
        return {w.field_name: w.field_value for p in doc for w in p.widgets()}


def pdfs(archive):
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        return {name: z.read(name) for name in z.namelist()}


FILAS = [
    {"alumno": "Ana Quispe", "beca": "sí", "turno": "tarde"},
    {"alumno": "Luis Rojas", "beca": "no", "turno": "Mañana"},
    {"alumno": "Ana Quispe", "beca": "x", "turno": ""},
]


class TestBatch(unittest.TestCase):
    def test_zip_one_pdf_per_row_keeps_fields_editable(self):
        files = pdfs(process(plantilla(), "batch", {"rows": FILAS, "flatten": False}))
        self.assertEqual(sorted(files), ["001.pdf", "002.pdf", "003.pdf"])
        first = valores(files["001.pdf"])
        self.assertEqual(first["alumno"], "Ana Quispe")
        self.assertNotIn(first["beca"], ("Off", False, ""))
        self.assertEqual(first["turno"], "Tarde")
        self.assertIn(valores(files["002.pdf"])["beca"], ("Off", False))

    def test_flatten_leaves_fixed_text(self):
        files = pdfs(process(plantilla(), "batch", {"rows": FILAS[:1], "flatten": True}))
        with fitz.open("pdf", files["001.pdf"]) as doc:
            self.assertEqual(len(list(doc[0].widgets())), 0)
            self.assertIn("Ana Quispe", doc[0].get_text())

    def test_names_are_sanitized_and_unique(self):
        names = ["Ana/Quispe: <1>", "Ana/Quispe: <1>", ""]
        files = pdfs(process(plantilla(), "batch", {"rows": FILAS, "names": names}))
        self.assertEqual(sorted(files), ["003.pdf", "Ana Quispe 1 (2).pdf", "Ana Quispe 1.pdf"])

    def test_single_pdf_merges_one_page_per_row(self):
        result = process(plantilla(), "batch", {"rows": FILAS, "mode": "single"})
        with fitz.open("pdf", result) as doc:
            self.assertEqual(len(doc), 3)
            self.assertEqual(len(list(doc[0].widgets())), 0)
            self.assertIn("Luis Rojas", doc[1].get_text())
            self.assertNotIn("Luis Rojas", doc[0].get_text())

    def test_rotated_template(self):
        files = pdfs(process(plantilla(90), "batch", {"rows": FILAS[:1]}))
        with fitz.open("pdf", files["001.pdf"]) as doc:
            self.assertEqual(doc[0].rotation, 90)
            self.assertIn("Ana Quispe", doc[0].get_text())

    def test_unknown_columns_are_ignored(self):
        rows = [{"alumno": "Ana", "otra": "x"}]
        files = pdfs(process(plantilla(), "batch", {"rows": rows}))
        with fitz.open("pdf", files["001.pdf"]) as doc:
            self.assertIn("Ana", doc[0].get_text())

    def test_errors(self):
        with fitz.open() as doc:
            doc.new_page()
            sin_campos = doc.tobytes()
        casos = [
            (plantilla(), {"rows": []}, "no tiene filas"),
            (plantilla(), {"rows": "x"}, "no tiene filas"),
            (plantilla(), {"rows": [1]}, "no tiene filas"),
            (plantilla(), {"rows": [{}] * 301}, "máximo por lote"),
            (plantilla(), {"rows": FILAS, "mode": "otro"}, "Opciones de lote"),
            (plantilla(), {"rows": FILAS, "flatten": "si"}, "Opciones de lote"),
            (plantilla(), {"rows": FILAS, "names": ["a"]}, "Opciones de lote"),
            (sin_campos, {"rows": FILAS}, "no tiene campos"),
            (plantilla(), {"rows": [{"turno": "Noche"}]}, "Fila 1"),
        ]
        for data, options, message in casos:
            with self.subTest(options=str(options)[:40]):
                with self.assertRaises(ValueError) as caught:
                    process(data, "batch", options)
                self.assertIn(message, str(caught.exception))

    def test_encrypted_is_refused(self):
        with fitz.open("pdf", plantilla()) as doc:
            locked = doc.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, user_pw="a", owner_pw="b")
        with self.assertRaises(ValueError) as caught:
            process(locked, "batch", {"rows": FILAS[:1]}, password="a")
        self.assertIn("protección", str(caught.exception))

    def test_template_is_not_modified(self):
        data = plantilla()
        process(data, "batch", {"rows": FILAS})
        self.assertEqual(valores(data)["alumno"], "")


if __name__ == "__main__":
    unittest.main()
