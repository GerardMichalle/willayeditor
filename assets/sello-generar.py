"""Genera sello-willay.txt: el sello del plan gratis como trazos PDF (ni imagen ni texto editable).

Se ejecuta a mano solo si cambia el diseño. Las letras salen de Arial Negrita de Windows."""
from math import cos, pi, radians, sin
from pathlib import Path
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

fuente = TTFont("C:/Windows/Fonts/arialbd.ttf")
glifos, mapa, em = fuente.getGlyphSet(), fuente.getBestCmap(), fuente["head"].unitsPerEm
AZUL, CLARO = "0.13 0.33 0.80", "0.66 0.74 0.94"
ops = []


class Trazo(BasePen):
    def __init__(self, a, b, c, d, e, f):
        super().__init__(glifos)
        self.m = (a, b, c, d, e, f)

    def punto(self, p):
        a, b, c, d, e, f = self.m
        return f"{a * p[0] + c * p[1] + e:.2f} {b * p[0] + d * p[1] + f:.2f}"

    def _moveTo(self, p):
        ops.append(self.punto(p) + " m")

    def _lineTo(self, p):
        ops.append(self.punto(p) + " l")

    def _curveToOne(self, p, q, r):
        ops.append(f"{self.punto(p)} {self.punto(q)} {self.punto(r)} c")

    def _closePath(self):
        ops.append("h")


def ancho(letra, cuerpo, espacio):
    return glifos[mapa[ord(letra)]].width * cuerpo / em + espacio


def letra_en(letra, cuerpo, x, y, giro):
    s, c = sin(giro) * cuerpo / em, cos(giro) * cuerpo / em
    glifos[mapa[ord(letra)]].draw(Trazo(c, s, -s, c, x, y))


def arco(texto, radio, cuerpo, espacio, arriba):
    total = sum(ancho(t, cuerpo, espacio) for t in texto) - espacio
    centro, sentido = (pi / 2, -1) if arriba else (3 * pi / 2, 1)
    avance = 0
    for t in texto:
        w = ancho(t, cuerpo, espacio) - espacio
        angulo = centro + sentido * (avance + w / 2 - total / 2) / radio
        giro = angulo + sentido * pi / 2
        x, y = 60 + radio * cos(angulo), 60 + radio * sin(angulo)
        letra_en(t, cuerpo, x - cos(giro) * w / 2, y - sin(giro) * w / 2, giro)
        avance += w + espacio


def circulo(x, y, r):
    k = r * .5523
    ops.append(f"{x + r:.2f} {y:.2f} m {x + r:.2f} {y + k:.2f} {x + k:.2f} {y + r:.2f} {x:.2f} {y + r:.2f} c "
               f"{x - k:.2f} {y + r:.2f} {x - r:.2f} {y + k:.2f} {x - r:.2f} {y:.2f} c "
               f"{x - r:.2f} {y - k:.2f} {x - k:.2f} {y - r:.2f} {x:.2f} {y - r:.2f} c "
               f"{x + k:.2f} {y - r:.2f} {x + r:.2f} {y - k:.2f} {x + r:.2f} {y:.2f} c h")


ops.append(f"{AZUL} RG {AZUL} rg")
for radio, grosor in ((57, 2.4), (53.4, .8), (35, 1.2)):
    ops.append(f"{grosor} w")
    circulo(60, 60, radio)
    ops.append("S")
arco("EDITADO CON WILLAY", 43.5, 9.4, .8, True)
arco("WILLAYEDU.COM", 51, 9, 1.1, False)
x = 60 - (sum(ancho(t, 9.4, 1.4) for t in "EDITOR") - 1.4) / 2
for t in "EDITOR":
    letra_en(t, 9.4, x, 42, 0)
    x += ancho(t, 9.4, 1.4)
ops.append("f")
# Logo al centro
for dx, dy in ((0, 9), (0, -9), (-9, 0), (9, 0)):
    circulo(60 + dx, 68 + dy, 4.2)
circulo(15.5, 59, 2)
circulo(104.5, 59, 2)
ops.append("f")
ops.append(f"{CLARO} rg 58.9 63.2 2.2 9.6 re f")

Path(__file__).with_name("sello-willay.txt").write_text("\n".join(ops) + "\n", encoding="ascii", newline="\n")
