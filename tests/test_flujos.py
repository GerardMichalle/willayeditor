"""Flujos en 1 clic (motor de Windows): orden de los pasos, unión de varios PDF y validación."""

import io
import json
import unittest

import pymupdf as fitz

import pdf_tools
from app import app


def _pdf(text, pages=1):
    with fitz.open() as doc:
        for _ in range(pages):
            doc.new_page(width=400, height=300).insert_text((40, 60), text, fontsize=14)
        return doc.tobytes()


class TestFlujos(unittest.TestCase):
    def test_merges_in_order_then_numbers_everything(self):
        steps = [dict(action="number", start=1, position="center"), dict(action="compress")]
        data = pdf_tools.flow(_pdf("Uno", 2), dict(steps=steps), [("b.pdf", _pdf("Dos")), ("c.pdf", _pdf("Tres"))])
        with fitz.open("pdf", data) as doc:
            self.assertEqual([p.get_text().split() for p in doc],
                             [["Uno", "1"], ["Uno", "2"], ["Dos", "3"], ["Tres", "4"]])

    def test_protects_last_and_seals_before(self):
        steps = [dict(action="watermark", text="COPIA", opacity=.2), dict(action="protect", password="clave")]
        data = pdf_tools.flow(_pdf("Uno"), dict(steps=steps, marca="Willay"))
        with fitz.open("pdf", data) as doc:
            self.assertTrue(doc.needs_pass)
            self.assertTrue(doc.authenticate("clave"))
            self.assertIn("COPIA", doc[0].get_text())
        plain = pdf_tools.flow(_pdf("Uno"), dict(steps=steps[:1]))
        sealed = pdf_tools.flow(_pdf("Uno"), dict(steps=steps[:1], marca="Willay"))
        with fitz.open("pdf", plain) as a, fitz.open("pdf", sealed) as b:
            self.assertNotEqual(a[0].get_pixmap().samples, b[0].get_pixmap().samples)

    def test_names_the_file_that_fails(self):
        with self.assertRaisesRegex(ValueError, "^malo.pdf: "):
            pdf_tools.flow(_pdf("Uno"), dict(steps=[]), [("malo.pdf", b"no es un pdf")])

    def test_rejects_unknown_steps(self):
        for steps in (None, "x", [dict(action="batch")], [None]):
            with self.assertRaises(ValueError):
                pdf_tools.flow(_pdf("Uno"), dict(steps=steps))

    def test_endpoint(self):
        client, headers = app.test_client(), {"X-Pliego": "1"}
        doc = client.post("/api/open", headers=headers,
                          data=dict(file=(io.BytesIO(_pdf("Uno")), "a.pdf"), password="")).get_json()
        pages = json.dumps([dict(src=0, hidden=[], items=[])]).encode()
        res = client.post("/api/tools", headers=headers, data=dict(
            key=doc["key"], action="flow", current="0", options=json.dumps(dict(steps=[])),
            pages=(io.BytesIO(pages), "pages"),
            extra=[(io.BytesIO(_pdf("Dos")), "b.pdf"), (io.BytesIO(_pdf("Tres")), "c.pdf")]))
        self.assertEqual(res.status_code, 200, res.get_json(silent=True))
        with fitz.open("pdf", res.data) as result:
            self.assertEqual([p.get_text().strip() for p in result], ["Uno", "Dos", "Tres"])
        client.post("/api/close", headers=headers, json={"key": doc["key"]})


if __name__ == "__main__":
    unittest.main()
