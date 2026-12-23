import sys
import unittest
from pathlib import Path

import fitz

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import motor  # noqa: E402


class ParrafoTest(unittest.TestCase):
    def test_interlineado_redondeado_no_parte_el_parrafo(self):
        # LibreOffice alterna 14.25 y 13.5 puntos entre renglones de un mismo párrafo
        doc = fitz.open()
        page = doc.new_page()
        for n, y in enumerate((156, 170.25, 183.75, 198, 211.5)):
            page.insert_text((51, y), f"Renglón {n + 1} de un mismo párrafo del documento", fontsize=10.5)
        blocks = motor.extract(page)
        self.assertEqual(len(blocks), 1)
        self.assertEqual(blocks[0]["text"].count("\n"), 4)


if __name__ == "__main__":
    unittest.main()
