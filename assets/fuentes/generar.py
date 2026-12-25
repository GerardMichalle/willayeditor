"""Prepara las letras extra del editor a partir de los originales de Google Fonts.

Uso: python assets/fuentes/generar.py <carpeta con una subcarpeta por letra>

De cada familia salen cuatro archivos livianos (normal, negrita, cursiva y negrita cursiva) que sirven igual para
la pantalla, el PDF y Word. Lo que la familia original no trae se dibuja aquí: la cursiva se inclina y la negrita
se engrosa. No llevan ligaduras ni ajuste entre pares de letras, porque el motor del PDF tampoco los usa y así
cada renglón mide lo mismo en todas partes. Solo se usan familias cuya licencia no reserva el nombre.
"""
import json
import math
import sys
from pathlib import Path

from fontTools.misc.transform import Transform
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont, newTable
from fontTools.varLib.instancer import instantiateVariableFont

# nombre, grupo, reemplazo mientras carga, carpeta del original
LETRAS = [
    ("Inter", "Modernas", "sans-serif", "inter"),
    ("Montserrat", "Modernas", "sans-serif", "montserrat"),
    ("Nunito", "Modernas", "sans-serif", "nunito"),
    ("Open Sans", "Modernas", "sans-serif", "opensans"),
    ("Outfit", "Modernas", "sans-serif", "outfit"),
    ("Poppins", "Modernas", "sans-serif", "poppins"),
    ("Roboto", "Modernas", "sans-serif", "roboto"),
    ("Cormorant Garamond", "Elegantes", "serif", "cormorantgaramond"),
    ("Crimson Pro", "Elegantes", "serif", "crimsonpro"),
    ("DM Serif Display", "Elegantes", "serif", "dmserifdisplay"),
    ("EB Garamond", "Elegantes", "serif", "ebgaramond"),
    ("Prata", "Elegantes", "serif", "prata"),
    ("Caveat", "A mano", "cursive", "caveat"),
    ("Great Vibes", "A mano", "cursive", "greatvibes"),
    ("Kalam", "A mano", "cursive", "kalam"),
    ("Pacifico", "A mano", "cursive", "pacifico"),
    ("Anton", "Para títulos", "sans-serif", "anton"),
    ("Bebas Neue", "Para títulos", "sans-serif", "bebasneue"),
    ("Cinzel", "Para títulos", "serif", "cinzel"),
    ("Oswald", "Para títulos", "sans-serif", "oswald"),
]
CARAS = ["Regular", "Bold", "Italic", "BoldItalic"]
SIGNOS = {
    *range(0x20, 0x7F), *range(0xA0, 0x180), 0x192, 0x1C4, *range(0x2C6, 0x2DE), *range(0x2010, 0x2028),
    0x2030, 0x2032, 0x2033, 0x2039, 0x203A, 0x2044, 0x2070, *range(0x2074, 0x207A), *range(0x2080, 0x208A),
    0x20AC, 0x2116, 0x2122, *range(0x2190, 0x2194), 0x2212, 0x2215, 0x2219, 0x221E, 0x2248, 0x2260, 0x2264, 0x2265,
}
FALTA = "La letra {} no trae todos los signos del español"
ESPANOL = set("ABCDEFGHIJKLMNÑOPQRSTUVWXYZabcdefghijklmnñopqrstuvwxyz0123456789ÁÉÍÓÚÜáéíóúü¿¡€“”‘’—–…•°ºª")


def redibujar(font, hacer):
    """Vuelve a trazar cada letra con `hacer(pluma)`; las compuestas quedan sueltas."""
    letras = font.getGlyphSet()
    nuevas = {}
    for nombre in font.getGlyphOrder():
        grabada = DecomposingRecordingPen(letras)
        letras[nombre].draw(grabada)
        pluma = TTGlyphPen(None)
        grabada.replay(hacer(pluma))
        nuevas[nombre] = pluma.glyph()
    for nombre, letra in nuevas.items():
        font["glyf"][nombre] = letra


def inclinar(font, grados=12):
    redibujar(font, lambda pluma: TransformPen(pluma, Transform(1, 0, math.tan(math.radians(grados)), 1, 0, 0)))
    font["post"].italicAngle = -grados


def engrosar(font, parte=24):
    """Negrita para una familia de un solo grosor: corre cada punto hacia afuera, como hace FreeType."""
    redibujar(font, lambda pluma: pluma)
    em = font["head"].unitsPerEm
    ancho, alto = em / parte / 2, em / parte / 5
    glyf, hmtx = font["glyf"], font["hmtx"]
    letras = {n: glyf[n] for n in font.getGlyphOrder() if glyf[n].numberOfContours > 0}
    area = 0
    for letra in letras.values():
        inicio = 0
        for fin in letra.endPtsOfContours:
            p = letra.coordinates[inicio:fin + 1]
            area += sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, [*p[1:], p[0]]))
            inicio = fin + 1
    giro = 1 if area < 0 else -1
    for letra in letras.values():
        nuevos, inicio = [], 0
        for fin in letra.endPtsOfContours:
            p = list(letra.coordinates[inicio:fin + 1])
            inicio = fin + 1
            for i, (x, y) in enumerate(p):
                def hacia(paso):
                    for k in range(1, len(p)):
                        q = p[(i + paso * k) % len(p)]
                        if q != (x, y):
                            d = math.hypot(q[0] - x, q[1] - y)
                            return (q[0] - x) / d, (q[1] - y) / d, d
                    return 0, 0, 0
                ex, ey, de = hacia(-1)
                sx, sy, ds = hacia(1)
                ex, ey = -ex, -ey
                coseno = ex * sx + ey * sy
                dx = dy = 0
                if de and ds and coseno > -0.9375:
                    d = coseno + 1
                    q = -giro * (sx * ey - sy * ex)
                    tope = min(de, ds)
                    vx, vy = -giro * (ey + sy), giro * (ex + sx)
                    dx = vx * ancho / d if ancho * q <= tope * d else vx * tope / q
                    dy = vy * alto / d if alto * q <= tope * d else vy * tope / q
                nuevos.append((round(x + ancho + dx), round(y + dy)))
        letra.coordinates = type(letra.coordinates)(nuevos)
    for nombre in font.getGlyphOrder():
        avance, _ = hmtx[nombre]
        letra = glyf[nombre]
        letra.recalcBounds(glyf)
        hmtx[nombre] = (avance + round(2 * ancho) if avance else 0, getattr(letra, "xMin", 0) or 0)


def abrir(carpeta, cara):
    """El original de una cara, y qué le falta para serlo: inclinarlo o engrosarlo."""
    negrita, cursiva = "Bold" in cara, "Italic" in cara
    archivos = sorted(carpeta.glob("*.ttf"))
    variables = [a for a in archivos if "[" in a.name]
    if variables:
        propia = [a for a in variables if ("-Italic[" in a.name) == cursiva]
        font = TTFont((propia or variables)[0])
        ejes = {e.axisTag: e for e in font["fvar"].axes}
        fijos = {t: e.defaultValue for t, e in ejes.items()}
        fijos["wght"] = min(700, ejes["wght"].maxValue) if negrita else 400
        return instantiateVariableFont(font, fijos), cursiva and not propia, False
    por = {a.stem.split("-")[1]: a for a in archivos}
    for nombre, inclina, engrosa in (
        (cara, False, False), ("Bold" if negrita else "Regular", True, False),
        ("Italic" if cursiva else "Regular", False, True), ("Regular", cursiva, negrita),
    ):
        if nombre in por:
            return TTFont(por[nombre]), inclina, engrosa
    raise SystemExit("Falta el original en " + str(carpeta))


def completar(font):
    """Los puntos suspensivos que no trae la familia se arman con tres puntos seguidos."""
    mapa = font.getBestCmap()
    if 0x2026 in mapa:
        return
    punto = mapa[0x2E]
    paso = font["hmtx"][punto][0]
    pluma = TTGlyphPen(font.getGlyphSet())
    for k in range(3):
        pluma.addComponent(punto, (1, 0, 0, 1, k * paso, 0))
    font.setGlyphOrder([*font.getGlyphOrder(), "puntos3"])
    font["glyf"]["puntos3"] = pluma.glyph()
    font["glyf"]["puntos3"].recalcBounds(font["glyf"])
    font["hmtx"]["puntos3"] = (paso * 3, font["hmtx"][punto][1])
    for tabla in font["cmap"].tables:
        if tabla.isUnicode():
            tabla.cmap[0x2026] = "puntos3"


def preparar(font, familia, cara, medidas):
    opciones = Options()
    opciones.hinting = False
    opciones.layout_features = []
    opciones.notdef_outline = True
    opciones.name_IDs = [0, 13, 14]
    opciones.drop_tables += ["GSUB", "GPOS", "GDEF", "kern", "STAT", "MVAR", "HVAR", "avar", "meta", "DSIG"]
    recorte = Subsetter(opciones)
    recorte.populate(unicodes=SIGNOS)
    recorte.subset(font)
    negrita, cursiva = "Bold" in cara, "Italic" in cara
    estilo = {"Regular": "Regular", "Bold": "Bold", "Italic": "Italic", "BoldItalic": "Bold Italic"}[cara]
    archivo = familia.replace(" ", "") + "-" + cara
    nombres = font["name"]
    for i, texto in ((1, familia), (2, estilo), (3, archivo + ";willay"), (4, f"{familia} {estilo}"),
                     (5, "Version 1.000; Willay Editor"), (6, archivo)):
        nombres.removeNames(nameID=i)
        nombres.setName(texto, i, 3, 1, 0x409)
    subida, bajada = medidas
    os2, hhea = font["OS/2"], font["hhea"]
    os2.version = max(4, os2.version)
    os2.fsType = 0
    os2.usWeightClass = 700 if negrita else 400
    # El bit 7 pide usar las medidas tipográficas: todas las caras dejan el mismo alto de renglón
    os2.fsSelection = 128 | (32 if negrita else 0) | (1 if cursiva else 0) | (0 if negrita or cursiva else 64)
    hhea.ascent = os2.sTypoAscender = subida
    hhea.descent = os2.sTypoDescender = -bajada
    hhea.lineGap = os2.sTypoLineGap = 0
    limites = [font["glyf"][n] for n in font.getGlyphOrder() if font["glyf"][n].numberOfContours]
    os2.usWinAscent = max(subida, max(g.yMax for g in limites))
    os2.usWinDescent = max(bajada, -min(g.yMin for g in limites))
    font["head"].macStyle = (1 if negrita else 0) | (2 if cursiva else 0)
    font["post"].formatType = 3
    suave = newTable("gasp")
    suave.version, suave.gaspRange = 1, {0xFFFF: 15}
    font["gasp"] = suave


def muestra(font, texto):
    """El nombre de la letra dibujado con ella misma: el menú la enseña sin descargarla."""
    letras, mapa = font.getGlyphSet(), font.getBestCmap()
    k = 100 / font["head"].unitsPerEm
    x, trazos = 0, SVGPathPen(letras, ntos=lambda n: str(round(n)))
    for c in texto:
        g = mapa[ord(c)]
        letras[g].draw(TransformPen(trazos, Transform(k, 0, 0, -k, x, 0)))
        x += letras[g].width * k
    return {"w": round(x), "d": trazos.getCommands()}


def main(origen):
    destino = Path(__file__).parent / "extra"
    destino.mkdir(exist_ok=True)
    for viejo in destino.glob("*.ttf"):
        viejo.unlink()
    lista, muestras, licencias = [], {}, []
    for familia, grupo, reemplazo, carpeta in LETRAS:
        original = origen / carpeta
        licencia = (original / "OFL.txt").read_text("utf-8").replace("\r\n", "\n")
        # Los de Adobe reservan solo el nombre «Source»
        if "reserved font name" in licencia.split("-----")[0].lower().replace("name 'source'", ""):
            raise SystemExit(familia + " reserva su nombre: no se puede recortar y conservarlo")
        licencias.append(f"{familia}: {licencia.split('This Font Software')[0].strip()}")
        medidas = None
        for cara in CARAS:
            font, inclina, engrosa = abrir(original, cara)
            em = font["head"].unitsPerEm
            if medidas is None:
                h = font["hhea"]
                medidas = ((h.ascent + h.lineGap / 2) / em, (-h.descent + h.lineGap / 2) / em)
            completar(font)
            preparar(font, familia, cara, [round(m * em) for m in medidas])
            if engrosa:
                engrosar(font)
            if inclina:
                inclinar(font)
            faltan = ESPANOL - {chr(c) for c in font.getBestCmap()}
            if faltan:
                raise SystemExit(FALTA.format(familia) + ": " + "".join(sorted(faltan)))
            font.save(destino / f"{familia.replace(' ', '')}-{cara}.ttf")
            if cara == "Regular":
                muestras[familia] = muestra(font, familia)
        subida, bajada = medidas
        lista.append({"nombre": familia, "grupo": grupo, "reemplazo": reemplazo,
                      "alto": round(subida + bajada, 4), "medio": round((subida - bajada) / 2, 4)})
        print(familia, lista[-1]["alto"])
    ofl = "This Font Software" + licencia.split("This Font Software", 1)[1]
    (destino / "OFL.txt").write_text("\n\n".join(licencias) + "\n\n" + ofl, "utf-8", newline="\n")
    escribir = lambda ruta, dato: ruta.write_text(json.dumps(dato, ensure_ascii=False, indent=1) + "\n", "utf-8", newline="\n")
    escribir(destino / "letras.json", lista)
    escribir(destino / "muestras.json", muestras)
    reglas = ["/* Letras extra. Lo genera assets/fuentes/generar.py: cada una se descarga solo cuando se usa */"]
    for x in lista:
        for cara in CARAS:
            reglas.append(
                "@font-face {\n  font-family: '%s';\n  font-weight: %s;\n  font-style: %s;\n  font-display: swap;\n"
                "  src: url('../assets/fuentes/extra/%s-%s.ttf');\n}" % (
                    x["nombre"], 700 if "Bold" in cara else 400, "italic" if "Italic" in cara else "normal",
                    x["nombre"].replace(" ", ""), cara))
    raiz = Path(__file__).parents[2]
    (raiz / "src/letrasExtra.css").write_text("\n".join(reglas) + "\n", "utf-8", newline="\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())
