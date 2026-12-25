"""Elección de la fuente de reemplazo para texto de PDF con fuentes que no están instaladas."""

import unittest

import pymupdf as fitz

import motor


def span(name, serif, bold=False, chars=()):
    flags = (fitz.TEXT_FONT_SERIFED if serif else 0) | (fitz.TEXT_FONT_BOLD if bold else 0)
    return {"font": name, "flags": flags, "size": 11, "color": 0, "chars": list(chars)}


def letters(text, family):
    font, x, result = motor._font(family, False, False), 0, []
    for c in text:
        width = font.text_length(c, fontsize=11)
        result.append({"c": c, "bbox": (x, 0, x + width, 11)})
        x += width
    return result


class FontMatchTest(unittest.TestCase):
    def test_known_sans_names_ignore_a_wrong_serif_flag(self):
        for name in ("DejaVuSans", "ABCDEF+LiberationSans", "Roboto-Regular", "OpenSans-Bold"):
            self.assertNotEqual(motor._style(span(name, True))["font"], "Times New Roman", name)

    def test_serif_names_stay_serif(self):
        self.assertEqual(motor._style(span("LiberationSerif", True))["font"], "Times New Roman")
        self.assertIn(motor._style(span("DejaVuSerif", True))["font"], ("Georgia", "Arial"))

    def test_unknown_name_is_decided_by_width(self):
        text = "con RUC 20000000000, domiciliado en la avenida"
        self.assertEqual(motor._style(span("F1", True, chars=letters(text, "Arial")))["font"], "Arial")
        real = motor._style(span("F1", True, chars=letters(text, "Times New Roman")))
        self.assertEqual(real["font"], "Times New Roman")

    def test_bundled_families_match_by_whole_name(self):
        for name, family in (("ABCDEF+Poppins-SemiBoldItalic", "Poppins"), ("InterVariable", "Inter"),
                             ("EBGaramond12-Regular", "EB Garamond"), ("DMSerifDisplay-Regular", "DM Serif Display"),
                             ("OpenSans-Light", "Open Sans"), ("BebasNeue", "Bebas Neue")):
            self.assertEqual(motor._style(span(name, False))["font"], family, name)
        for name, other in (("Interstate-Bold", "Inter"), ("Antonio-Regular", "Anton"),
                            ("OpenSansCondensed-Light", "Open Sans"), ("CinzelDecorative-Bold", "Cinzel")):
            self.assertNotEqual(motor._style(span(name, False))["font"], other, name)

    def test_bundled_families_come_from_the_editor(self):
        self.assertEqual(len(motor._OWN), 20)
        self.assertTrue(all(path.parent == motor._BUNDLED for f in motor._OWN for path in motor._FACES[f]))


if __name__ == "__main__":
    unittest.main()
