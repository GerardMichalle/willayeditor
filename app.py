"""Local-only PDF workspace. The browser sends edits, never a filesystem path."""
import argparse
import base64
import io
import json
import math
import os
from pathlib import Path
import re
import secrets
import sys
import threading
import time
import webbrowser
from contextlib import contextmanager
from dataclasses import dataclass, field
from functools import lru_cache

import pymupdf as fitz
from flask import Flask, Response, abort, jsonify, request, send_from_directory
from PIL import Image
from werkzeug.exceptions import HTTPException

import motor
import ocr_local
import ai_engine
import semantic
import pdf_tools
import forms_pdf
import tables_pdf
import embedded
import conversions

ROOT = Path(__file__).resolve().parent
app = Flask(__name__, static_folder=None)
app.config.update(MAX_CONTENT_LENGTH=180 * 1024**2, TRUSTED_HOSTS=["127.0.0.1", "localhost"])
LOCK = threading.RLock()
last_seen = time.monotonic()


@dataclass
class Document:
    data: bytes
    password: str
    name: str
    pages: list = field(default_factory=list)
    index: list = field(default_factory=list)
    scans: dict = field(default_factory=dict)
    seen: float = field(default_factory=time.monotonic)

    def open(self):
        doc = fitz.open(stream=self.data, filetype="pdf")
        if doc.needs_pass or self.password:
            auth = doc.authenticate(self.password)
            if not auth:
                doc.close()
                abort(401, "Este PDF requiere una contraseña válida.")
        else:
            auth = 1
        if not doc.permissions & fitz.PDF_PERM_MODIFY and not auth & 4:
            doc.close()
            abort(401, "Se requiere la contraseña de propietario para modificar este archivo.")
        return doc


documents: dict[str, Document] = {}


@app.before_request
def guard():
    global last_seen
    if request.path.startswith("/api/"):
        if (request.headers.get("X-Pliego") != "1" or
                request.headers.get("Sec-Fetch-Site", "same-origin") not in ("same-origin", "none") or
                request.headers.get("Origin", request.host_url[:-1]) != request.host_url[:-1]):
            abort(403, "Solicitud externa bloqueada.")
        last_seen = time.monotonic()


@app.after_request
def secure(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = ("default-src 'self'; img-src 'self' data: blob:; "
                                                  # Al citar se buscan los datos del libro, el artículo o el video
                                                  "connect-src 'self' https://api.crossref.org https://api.datacite.org "
                                                  "https://openlibrary.org https://www.youtube.com; "
                                                  "style-src 'self' 'unsafe-inline'; object-src 'none'; "
                                                  "frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    return response


@app.errorhandler(Exception)
def error(exc):
    if isinstance(exc, HTTPException):
        msg = "El archivo supera el límite de 180 MB." if exc.code == 413 else exc.description
        return jsonify(error=msg), exc.code
    if isinstance(exc, (fitz.FileDataError, fitz.EmptyFileError)):
        return jsonify(error="No se pudo abrir este PDF. Revisa que sea un archivo válido."), 422
    if request.path.startswith("/api/ai/") and not isinstance(exc, ValueError):
        return jsonify(error="No se pudo obtener una respuesta. Comprueba el modelo y la conexión."), 502
    if isinstance(exc, (ValueError, RuntimeError)):
        return jsonify(error=str(exc)[:280] or "Contenido PDF incompatible."), 422
    if not getattr(sys, "frozen", False):
        app.logger.exception("Error de procesamiento")
    return jsonify(error="Error al procesar el documento. El original sigue intacto."), 422


@app.get("/")
def index():
    return send_from_directory(ROOT / "web", "index.html")


@app.get("/favicon.ico")
@app.get("/favicon.svg")
@app.get("/apple-touch-icon.png")
def icon():
    return send_from_directory(ROOT / "web", request.path[1:])


@app.get("/assets/<path:name>")
def static_asset(name):
    return send_from_directory(ROOT / "web" / "assets", name)


def public(blocks):
    return [{k: v for k, v in b.items() if not k.startswith("_")} for b in blocks]


def lookup(key):
    session = documents.get(key)
    if session is None:
        abort(410, "La sesión se cerró. Vuelve a abrir el PDF.")
    session.seen = time.monotonic()
    return session


@app.post("/api/open")
def load():
    with LOCK:
        kind = request.form.get("kind")
        if kind == "demo":
            name = "Casa del Valle.pdf"
            data = (ROOT / "assets" / "demo.pdf").read_bytes()
        elif kind == "structure":
            name = "Taller de arquitectura.pdf"
            data = (ROOT / "assets" / "estructura.pdf").read_bytes()
        elif kind == "blank":
            name = "Sin título.pdf"
            with fitz.open() as blank:
                blank.new_page(width=595.276, height=841.89)
                data = blank.tobytes()
        else:
            source = request.files["file"]
            name = Path(source.filename or "Documento.pdf").name
            data = source.read()
        return jsonify(register_pdf(data, name, request.form.get("password", "")))


def register_pdf(data, name, password):
    """Index a complete revision before switching the editor to it. Caller holds LOCK."""
    if b"%PDF-" not in data[:1024]:
        abort(422, "Selecciona un archivo PDF válido.")
    session = Document(data, password, name)
    with session.open() as doc:
        if len(doc) < 1:
            abort(422, "El documento no contiene páginas.")
        protected = doc.xref_get_key(-1, "Encrypt")[0] != "null"
        if pdf_tools._signed(doc, data):
            abort(422, "El PDF tiene una firma digital. Usa una copia sin firmar para editar.")
        for page in doc:
            if page.rect.is_empty or page.rect.is_infinite:
                abort(422, "Se encontró una página con dimensiones inválidas.")
            items = motor.extract(page)
            # Resources may be shared with a duplicate page. Only count images
            # actually drawn here, including inline images with no resource ID.
            images = embedded.placements(page)
            fields = forms_pdf.extract(page) if doc.is_form_pdf else []
            session.pages.append(dict(src=page.number, w=page.rect.width, h=page.rect.height,
                                      fields=fields, blocks=public(items), hasImages=bool(images), images=images,
                                      blank=not (items or fields or images or page.get_contents() or page.first_annot)))
            session.index.append({block["id"]: block for block in items})
    key = secrets.token_urlsafe(24)
    for old, item in list(documents.items()):
        if time.monotonic() - item.seen > 7200:
            documents.pop(old)
    documents[key] = session
    return dict(key=key, name=name, pages=session.pages, fonts=motor.FONT_FAMILIES,
                protected=protected, bytes=len(data))


@app.post("/api/ping")
def ping():
    with LOCK:
        for key in request.json.get("keys", [request.json.get("key")]):
            session = documents.get(key)
            if session:
                session.seen = time.monotonic()
    return "", 204


@app.post("/api/close")
def close():
    with LOCK:
        for key in request.json.get("keys", [request.json.get("key")]):
            documents.pop(key, None)
    return "", 204


@app.post("/api/original")
def original():
    return Response(lookup(request.json["key"]).data, mimetype="application/pdf")


def source_index(session, src):
    if type(src) is not int or not 0 <= src < len(session.pages):
        abort(422, "Página de origen inválida.")
    return src


@app.post("/api/ocr-images")
def ocr_images():
    """Insert pending images into a temporary PDF base, leaving text and form edits live."""
    req = request.json
    shared_images(req["pages"])
    with LOCK:
        session = lookup(req["key"])
        sources = []
        with session.open() as doc:
            for sheet in req["pages"]:
                src = sheet["src"]
                if src is None:
                    page = blank(doc, sheet)
                else:
                    src = source_index(session, src)
                    if sheet.get("duplicate"):
                        if next(doc[src].widgets(), None):
                            abort(422, "No se puede duplicar una página de formulario.")
                        doc.fullcopy_page(src)
                        src = len(doc) - 1
                    page = doc[src]
                images = sheet["items"]
                if not (images or sheet.get("imageEdits")) or any(item.get("kind") != "image" for item in images):
                    abort(422, "La página no contiene imágenes nuevas.")
                paint(page, session, {"src": None, "items": images, "imageEdits": sheet.get("imageEdits")}, True)
                sources.append(page.number)
            data = doc.tobytes(garbage=3, deflate=True, encryption=fitz.PDF_ENCRYPT_KEEP)
        revision = register_pdf(data, session.name, session.password)
        # Existing OCR caches on unaffected sheets remain valid. The session
        # is committed by the client only after successful recognition.
        target = documents[revision["key"]]
        target.scans = {k: v for k, v in session.scans.items() if k[0] not in sources}
        return jsonify(document=revision, sources=sources)


@app.post("/api/ocr")
def ocr():
    with LOCK:
        req = request.json
        session = lookup(req["key"])
        src = source_index(session, req["src"])
        mixed = bool(session.pages[src]["blocks"])
        if mixed and (not session.pages[src]["hasImages"] or req.get("mixed") is not True):
            abort(422, "La página ya contiene texto digital.")
        lang = req.get("lang", "spa+eng")
        mode = req.get("mode", "auto")
        if lang not in ("spa", "eng", "spa+eng") or mode not in ("auto", "foto", "papel"):
            abort(422, "Elige un idioma y tipo de fondo disponibles.")
        token = (src, lang, mode)
        if token not in session.scans:
            with session.open() as doc:
                page = doc[src]
                blocks = ocr_local.recognize(page, lang, mode)
                if mixed:
                    blocks = ocr_local.mixed_scan(page, blocks, session.pages[src]["blocks"])
                session.scans[token] = {b["id"]: b for b in blocks}
        if not mixed:
            session.index[src] = session.scans[token]
        return jsonify(blocks=public(session.scans[token].values()))


def index_for(session, spec):
    src = source_index(session, spec["src"])
    if spec.get("ocr"):
        token = (src, spec["ocr"], spec.get("ocrMode", "auto"))
        if token not in session.scans:
            abort(422, "Falta el reconocimiento de la página. Vuelve a abrir el proyecto.")
        if session.pages[src]["blocks"]:
            return {**session.index[src], **session.scans[token]}
        return session.scans[token]
    return session.index[src]


@app.post("/api/tables")
def tables():
    with LOCK:
        req = request.json
        session = lookup(req["key"])
        idx = index_for(session, req)
        with session.open() as doc:
            found = tables_pdf.detect(doc[req["src"]], list(idx.values()))
        return jsonify(tables=found)


def num(value, lo, hi):
    if not isinstance(value, (float, int)) or not math.isfinite(value) or not lo <= value <= hi:
        abort(422, "Tamaño o posición fuera de rango.")
    return value


def place(page, change):
    x, y = num(change["x"], -100000, 100000), num(change["y"], -100000, 100000)
    w, h = num(change["w"], .01, 100000), num(change["h"], .01, 100000)
    return fitz.Rect(x, y, x + w, y + h) * page.derotation_matrix


def draw_note(page, item):
    """Papel de color con la esquina inferior derecha doblada."""
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", item["color"]):
        abort(422, "Revisa el color de la nota.")
    x, y, w, h = (float(item[k]) for k in ("x", "y", "w", "h"))
    fold = min(12, w / 3, h / 3)
    right, bottom = x + w, y + h
    color = tuple(v / 255 for v in bytes.fromhex(item["color"][1:]))

    def shape(points, fill):
        page.draw_polyline([fitz.Point(*pt) * page.derotation_matrix for pt in points],
                           color=None, fill=fill, width=0, closePath=True)

    shape([(x, y), (right, y), (right, bottom - fold), (right - fold, bottom), (x, bottom)], color)
    shape([(right, bottom - fold), (right - fold, bottom - fold), (right - fold, bottom)],
          tuple(v * .86 for v in color))


@contextmanager
def upright(page):
    """Permite escribir en la hoja sin su giro; entrega la matriz que lleva los puntos de pantalla al PDF."""
    rotation, display = page.rotation, motor._rotation(page)
    if rotation:
        page.set_rotation(0)
    try:
        yield ~(page.transformation_matrix * display)
    finally:
        if rotation:
            page.set_rotation(rotation)


def blending(page, fill, stroke, behind):
    """Transparencia y, detrás del texto, mezcla con la hoja: así se lee también sobre un escaneo o fondo blanco."""
    if fill >= 1 and not behind:
        return b""
    state = page.parent.get_new_xref()
    blend = "/BM/Multiply" if behind else ""
    page.parent.update_object(state, f"<</Type/ExtGState/ca {fill:.3f}/CA {stroke:.3f}{blend}>>")
    embedded._private_resources(page.parent, page.xref, "ExtGState")
    page.parent.xref_set_key(page.xref, f"Resources/ExtGState/PliegoGs{state}", f"{state} 0 R")
    return f"/PliegoGs{state} gs\n".encode()


def draw_shapes(page, items):
    """Figuras dibujadas: los trazos llegan calculados por el editor, en puntos de la hoja."""
    code = []
    with upright(page) as matrix:
        for item in items:
            for line in item["trazos"]:
                if not re.fullmatch(r"#[0-9a-fA-F]{6}", line["color"]):
                    abort(422, "Revisa el color del dibujo.")
                color = " ".join(f"{v / 255:.4f}" for v in bytes.fromhex(line["color"][1:]))
                width, fill = num(line["grosor"], 0, 1000), num(line.get("relleno") or 0, 0, 1)
                code.append(f"q {color} RG {color} rg 1 J 1 j {width:.3f} w\n")
                code.append(blending(page, fill or 1, 1, item.get("behind")).decode())
                for name, *points in line["pasos"]:
                    if len(points) != {"m": 2, "l": 2, "c": 6, "z": 0}.get(name):
                        abort(422, "Revisa la forma del dibujo.")
                    code.append("".join(f"{num(v, -100000, 100000):.3f} " for v in points)
                                + ("h" if name == "z" else name) + "\n")
                code.append(("B" if width else "f") if fill else "S")
                code.append("\nQ\n")
        layer = page.new_shape()
        layer.totalcont = "\nq\n" + embedded._cm(matrix).decode() + "".join(code) + "Q\n"
        layer.commit()


@lru_cache(maxsize=2)
def picture(data):
    """Imagen ya comprobada; un logo repetido en todas las páginas se revisa una sola vez."""
    raw = base64.b64decode(data.split(",", 1)[1], validate=True)
    with Image.open(io.BytesIO(raw)) as im:
        if im.format not in ("JPEG", "PNG") or im.width * im.height > 36_000_000:
            abort(422, "Usa una imagen PNG o JPG de hasta 36 megapíxeles.")
        im.verify()
    return raw


def draw_photo(page, raw, item):
    """Imagen girada, recortada, volteada, transparente o detrás del texto."""
    x, y, w, h = (float(item[k]) for k in ("x", "y", "w", "h"))
    angle = num(item.get("angle") or 0, -3600, 3600)
    opacity = num(item.get("opacity", 1), 0, 1)
    crop = item.get("crop") or [0, 0, 1, 1]
    if not isinstance(crop, list) or len(crop) != 4:
        abort(422, "Revisa el recorte de la imagen.")
    left, top = (num(v, 0, 1) for v in crop[:2])
    width, height = (w / num(crop[2], .0001, 1), h / num(crop[3], .0001, 1))
    flip_x, flip_y = bool(item.get("flipX")), bool(item.get("flipY"))
    doc = page.parent
    with upright(page) as matrix:
        # Se inserta como siempre y se reescribe solo la instrucción que la coloca
        page.insert_image(page.rect, stream=raw, keep_proportion=False)
        content = page.get_contents()[-1]
        name = re.search(rb"/(\S+) Do", doc.xref_stream(content)).group(1)
        # El marco gira sobre su esquina, como en pantalla; dentro va la imagen entera y lo que sobra se recorta
        frame = fitz.Matrix(angle) * fitz.Matrix(1, 0, 0, 1, x, y) * matrix
        flip = fitz.Matrix(-1 if flip_x else 1, 0, 0, -1 if flip_y else 1, w if flip_x else 0, h if flip_y else 0)
        whole = fitz.Matrix(width, 0, 0, -height, -left * width, (1 - top) * height)
        look = blending(page, opacity, opacity, item.get("behind"))
        doc.update_stream(content, b"\nq\n" + embedded._cm(frame) + look + f"0 0 {w:.5f} {h:.5f} re W n\n".encode()
                          + embedded._cm(flip) + embedded._cm(whole) + b"/" + name + b" Do\nQ\n")


def paint(page, session, spec, draw):
    embedded.edit(page, spec.get("imageEdits"))
    src = spec["src"]
    if src is not None:
        idx = index_for(session, spec)
        if any(key not in idx for key in spec["hidden"]):
            abort(422, "Falta el texto de origen. Vuelve a abrir el documento.")
        originals = [idx[key] for key in set(spec["hidden"])]
        if originals:
            if any(page.annots(types=[fitz.PDF_ANNOT_REDACT])):
                abort(422, "La página tiene censuras pendientes. Resuélvelas antes de editar el texto.")
            digital = [b for b in originals if not b.get("ocr")]
            scanned = [b for b in originals if b.get("ocr")]
            if digital:
                motor.remove(page, digital)
            if scanned:
                motor.remove_invisible(page, scanned)
                ocr_local.erase(page, scanned)
    if spec.get("fields"):
        forms_pdf.apply(page, spec["fields"])
    if spec.get("newFields"):
        forms_pdf.create(page, spec["newFields"])
    if not draw:
        return
    blocks, shapes = [], []
    for item in spec["items"]:
        rect = place(page, item)
        kind = item.get("kind", "text")
        # Cada objeto queda encima de los anteriores: primero sale lo que estaba pendiente
        if kind in ("image", "mark", "note", "shape") and blocks:
            motor.draw(page, blocks)
            blocks = []
        if kind != "shape" and shapes:
            draw_shapes(page, shapes)
            shapes = []
        if kind == "image":
            raw = picture(item["data"])
            if any(item.get(k) for k in ("angle", "flipX", "flipY", "crop", "behind")) or item.get("opacity", 1) < 1:
                draw_photo(page, raw, item)
            else:
                page.insert_image(rect, stream=raw, rotate=page.rotation, keep_proportion=False)
        elif kind == "mark":
            color = bytes.fromhex(item["color"][1:])
            page.draw_rect(rect, color=None, fill=tuple(v / 255 for v in color),
                           fill_opacity=.38, width=0)
        elif kind == "note":
            draw_note(page, item)
        elif kind == "shape":
            shapes.append(item)
        else:
            if (item["font"] not in motor.FONT_FAMILIES or
                    not re.fullmatch(r"#[0-9a-fA-F]{6}", item["color"])):
                abort(422, "Revisa la fuente y el color del texto.")
            num(item["size"], .1, 3000)
            num(item["lineHeight"], .1, 10)
            num(item.get("letterSpacing", 0), -50, 100)
            if item["text"].strip():
                blocks.append(item)
    if blocks:
        motor.draw(page, blocks)
    if shapes:
        draw_shapes(page, shapes)


def blank(doc, spec):
    return doc.new_page(width=num(spec["w"], 1, 100000), height=num(spec["h"], 1, 100000))


@app.post("/api/render")
def render():
    with LOCK:
        req = request.json
        session = lookup(req["key"])
        spec = req["page"]
        with session.open() as doc:
            src = spec["src"]
            page = doc[source_index(session, src)] if src is not None else blank(doc, spec)
            paint(page, session, spec, req.get("preview", False))
            scale = min(num(req["scale"], .001, 12), 6400 / max(page.rect.width, page.rect.height),
                        math.sqrt(16_000_000 / page.rect.get_area()))
            pixmap = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
            return Response(pixmap.tobytes("png"), mimetype="image/png")


@app.post("/api/cortes")
def cortes():
    """Por dónde corta la imprenta cada página (x, y, ancho y alto, de 0 a 1), o None si se usa entera."""
    with LOCK:
        session = lookup(request.json["key"])
        salida = []
        with session.open() as doc:
            for page in doc:
                hoja, borde = page.rect, page.cropbox
                caja = (page.trimbox - (borde.x0, borde.y0, borde.x0, borde.y0)) * page.rotation_matrix & hoja
                parte = [caja.x0 / hoja.width, caja.y0 / hoja.height, caja.width / hoja.width, caja.height / hoja.height]
                entera = min(parte[2:]) < .5 or min(parte[2:]) > .995
                salida.append(None if entera else parte)
        return jsonify(salida)


@app.post("/api/export")
def export():
    req = request.json
    session = lookup(req["key"])
    data = export_pdf(session, req["pages"], req.get("extras"))
    if req.get("marca"):
        data = pdf_tools.stamp(data, req["marca"], session.password)
    return Response(data, mimetype="application/pdf")


def add_links(doc, extras):
    """Enlaces, marcadores y título de un documento escrito en el editor (src/escribir/enlaces.ts)."""
    def spot(item):
        page = num(item["hoja"], 0, len(doc) - 1)
        return int(page), fitz.Point(0, num(item["y"], -1000, 100000))

    links, marks = extras.get("enlaces") or [], extras.get("marcadores") or []
    if len(links) > 20000 or len(marks) > 5000:
        abort(422, "El documento tiene demasiados enlaces.")
    title = extras.get("titulo")
    if isinstance(title, str) and title:
        doc.set_metadata({**doc.metadata, "title": title[:300]})
    for link in links:
        page, _ = spot({**link, "y": 0})
        area = {"from": fitz.Rect([num(v, -100000, 100000) for v in link["caja"]])}
        if link.get("a"):
            target, point = spot(link["a"])
            area.update(kind=fitz.LINK_GOTO, page=target, to=point, zoom=0)
        elif re.match(r"https?://", str(link.get("url")), re.I):
            area.update(kind=fitz.LINK_URI, uri=link["url"][:4000])
        else:
            abort(422, "Revisa los enlaces del documento.")
        doc[page].insert_link(area)
    toc, level = [], 0
    for mark in marks:
        # Un título de tercer nivel sin uno de segundo encima cuelga del que haya
        level = max(1, min(int(num(mark["nivel"], 1, 9)), level + 1))
        page, point = spot(mark)
        toc.append([level, str(mark["texto"])[:1000], page + 1,
                    {"kind": fitz.LINK_GOTO, "page": page, "to": point, "zoom": 0}])
    if toc:
        # Todos quedan desplegados, como en la versión web
        doc.set_toc(toc, collapse=9)


def shared_images(specs):
    """El editor envía una sola vez la imagen que se repite en varias páginas (src/recursos.ts)."""
    seen = []
    for spec in specs:
        for item in spec.get("items") or []:
            data = item.get("data")
            if not isinstance(data, str):
                continue
            if not data.startswith("#"):
                seen.append(data)
            elif data[1:].isdecimal() and int(data[1:]) < len(seen):
                item["data"] = seen[int(data[1:])]
            else:
                abort(422, "Falta una imagen del documento.")


def export_pdf(session, specs, extras=None):
    shared_images(specs)
    with LOCK:
        if not specs:
            abort(422, "Incluye al menos una página.")
        if (len(specs) == len(session.pages) and
                all(p["src"] == i and not p["hidden"] and not p["items"] and not p.get("ocr")
                    and not p.get("fields") and not p.get("newFields") and not p.get("imageEdits")
                    for i, p in enumerate(specs))):
            return session.data
        with session.open() as doc:
            order = []
            # MuPDF select() removes the AcroForm dictionary. Keep original field
            # references intact even when inserting new pages between old ones.
            fields = {p.number for p in doc if next(p.widgets(), None) is not None} if doc.is_form_pdf else set()
            for spec in specs:
                src = spec["src"]
                if src is None:
                    order.append(blank(doc, spec).number)
                elif source_index(session, src) in order:
                    if src in fields:
                        abort(422, "No se puede duplicar una página con campos de formulario. Deshaz la duplicación.")
                    doc.fullcopy_page(src)
                    order.append(len(doc) - 1)
                else:
                    order.append(src)
            if fields and order != list(range(len(doc))):
                if fields.difference(order):
                    abort(422, "Faltan páginas con campos de formulario. Restáuralas o usa Extraer páginas.")
                current = list(range(len(doc)))
                for target, source in enumerate(order):
                    pos = current.index(source, target)
                    if pos != target:
                        doc.move_page(pos, target)
                        current.insert(target, current.pop(pos))
                if len(order) < len(doc):
                    doc.delete_pages(len(order), len(doc) - 1)
            elif order != list(range(len(doc))):
                doc.select(order)
            for i, spec in enumerate(specs):
                page = doc[i]
                searchable = []
                if spec.get("ocr") and spec["src"] is not None and not any(
                        span.get("type") == 3 for span in page.get_texttrace()):
                    # Preserve unmodified scans visually while making the recognized
                    # lines searchable. Never overlay an existing OCR text layer.
                    idx = index_for(session, spec)
                    searchable = [b for b in idx.values() if b.get("ocr") and b["id"] not in spec["hidden"]]
                paint(page, session, spec, True)
                if searchable:
                    motor.draw(page, searchable, invisible=True)
            if extras:
                add_links(doc, extras)
            if not doc.is_form_pdf and any(p.get("ocr") or any(b.get("kind", "text") == "text" for b in p["items"]) for p in specs):
                doc.subset_fonts()
            data = doc.tobytes(garbage=pdf_tools.cleanup(doc), deflate=True, encryption=fitz.PDF_ENCRYPT_KEEP)
        return data


@app.post("/api/convert")
def convert():
    req = request.json
    with LOCK:
        session = lookup(req["key"])
        with session.open() as source:
            if not source.permissions & fitz.PDF_PERM_COPY and not source.authenticate(session.password) & 4:
                abort(403, "Este documento requiere permiso para copiar el contenido.")
        data = export_pdf(session, req["pages"])
        if req.get("marca"):
            data = pdf_tools.stamp(data, req["marca"], session.password)
        with fitz.open("pdf", data) as doc:
            if doc.needs_pass and not doc.authenticate(session.password):
                abort(401, "No se pudo abrir la versión editada.")
            content, mime = conversions.convert(doc, req)
        return Response(content, mimetype=mime)


@app.post("/api/tools")
def tools():
    session = lookup(request.form["key"])
    specs = json.load(request.files["pages"])
    extra = request.files.get("extra")
    options = json.loads(request.form["options"])
    with LOCK:
        data = export_pdf(session, specs)
        report = {}
        action = request.form["action"]
        if action == "flow":
            extras = [(Path(f.filename or "PDF").name, f.read()) for f in request.files.getlist("extra")]
            result = pdf_tools.flow(data, options, extras, session.password)
            return Response(result, mimetype="application/pdf", headers={"X-Original-Size": str(len(data))})
        # La marca solo va en lo que se descarga, nunca en el documento que se sigue editando.
        marca = "" if request.form.get("apply") == "1" else options.get("marca")
        if marca and action == "batch":
            data = pdf_tools.stamp(data, marca, session.password)
        result = pdf_tools.process(data, request.form["action"], options,
                                   extra.read() if extra else None, session.password, report)
        if isinstance(result, dict):
            return jsonify(result)
        if action == "batch":
            kind = "application/zip" if options.get("mode", "zip") == "zip" else "application/pdf"
            return Response(result, mimetype=kind, headers={"X-Batch-Count": str(len(options["rows"]))})
        limit = pdf_tools.limit_bytes(options) if action == "compress" else 0
        target = dict(limit=limit, reached=len(result) <= limit) if limit else None
        if request.form.get("apply") == "1":
            if action == "compress" and len(result) >= len(data):
                return jsonify(unchanged=True, target=target)
            if action == "redact" and not report["redacted"]:
                return jsonify(unchanged=True, redacted=0)
            password = options["password"] if action == "protect" else session.password
            focus = request.form.get("current", type=int)
            if action in ("rotate", "number", "watermark"):
                selected = pdf_tools._selection(options.get("range", ""), len(specs))
                if focus not in selected:
                    focus = selected[0]
            revision = register_pdf(result, session.name, password)
            return jsonify(document=revision, previous=len(data), focus=focus, target=target,
                           redacted=report.get("redacted"))
        if marca:
            password = options["password"] if action == "protect" else session.password
            result = pdf_tools.stamp(result, marca, password)
    headers = {"X-Original-Size": str(len(data))}
    if "redacted" in report:
        headers["X-Redacted"] = str(report["redacted"])
    if target:
        headers["X-Target-Reached"] = "1" if target["reached"] else "0"
    return Response(result, mimetype="application/pdf", headers=headers)


@app.post("/api/ai/catalog")
def catalog():
    lookup(request.json["key"])
    result = ai_engine.catalog()
    result["embeddings"] = semantic.models() if not result.get("ollamaError") else []
    return jsonify(result)


@app.post("/api/ai/search")
def search():
    req = request.json
    lookup(req["key"])
    return jsonify(hits=semantic.search(req["model"], req["query"], req["chunks"]))


@app.post("/api/ai/generate")
def generate():
    req = request.json
    lookup(req["key"])
    # Never give the provider a session object, document bytes or file names.
    args = {k:req[k] for k in ("provider", "model", "apiKey", "task", "instruction",
                              "context", "allowCloud") if k in req}
    return jsonify(ai_engine.generate(args))


def main():
    from waitress import create_server
    parser = argparse.ArgumentParser(description="Editor de PDF local")
    parser.add_argument("--port", type=int, default=5193 if getattr(sys, "frozen", False) else 5186)
    parser.add_argument("--server", action="store_true", help="Solo servidor para desarrollo")
    args = parser.parse_args()
    try:
        server = create_server(app, host="127.0.0.1", port=args.port, threads=4)
    except OSError:
        if args.server:
            raise
        server = create_server(app, host="127.0.0.1", port=0, threads=4)
    url = f"http://127.0.0.1:{server.effective_port}/"
    if not args.server:
        def monitor():
            while True:
                time.sleep(15)
                with LOCK:
                    # Allow suspended tabs to resume after the PC wakes up.
                    if time.monotonic() - last_seen > (43200 if documents else 90):
                        os._exit(0)
        threading.Thread(target=monitor, daemon=True).start()
        webbrowser.open(url)
    elif sys.stdout:
        print(url, flush=True)
    server.run()


if __name__ == "__main__":
    main()
