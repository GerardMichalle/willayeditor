"""Cambiar un texto no debe tocar al vecino, aunque en texto justificado las letras se monten un poco."""

import unittest

import pymupdf as fitz

import motor


class OverlapTest(unittest.TestCase):
    def test_neighbour_overlapping_the_edge_is_kept(self):
        font = fitz.Font("helv")
        for overlap in (.3, .8, 1.5):
            with fitz.open() as doc:
                page = doc.new_page()
                page.insert_text((50, 100), "identificado con", fontsize=11)
                end = 50 + font.text_length("identificado con", fontsize=11)
                # El vecino empieza antes de que termine el anterior, en otra fuente para que sea otro cuadro.
                page.insert_text((end - overlap, 100), "DNI 00000000", fontname="hebo", fontsize=11)
                blocks = motor.extract(page)
                self.assertEqual(len(blocks), 2)
                motor.remove(page, [blocks[0]])
                self.assertEqual(page.get_text().strip(), "DNI 00000000", overlap)


if __name__ == "__main__":
    unittest.main()
