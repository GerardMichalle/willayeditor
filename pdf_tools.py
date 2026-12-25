"""Herramientas de documento de Pliego. Todas operan sobre copias en memoria."""

from pathlib import Path
from contextlib import contextmanager
from difflib import SequenceMatcher
import io
from math import cos, radians, sin
import re
from unicodedata import normalize
import zipfile

import pymupdf as fitz

import forms_pdf


def _selection(value, count):
    """Páginas físicas en el orden indicado, sin aplicar dos veces una acción."""
    if not isinstance(value, str):
        raise ValueError("Indica las páginas con números y comas, por ejemplo 1-3,5.")
    if not value.strip():
        return list(range(count))
    chosen = {}
    for chunk in value.split(","):
        group = re.fullmatch(r"\s*([0-9]{1,10})(?:\s*[-–—]\s*([0-9]{1,10}))?\s*", chunk)
        if not group:
            raise ValueError("Rango de páginas incorrecto. Prueba con 1-3,5.")
        start = int(group[1])
        end = int(group[2] or group[1])
        if not 1 <= start <= end <= count:
            raise ValueError(f"Usa páginas del 1 al {count} e intervalos en orden ascendente.")
        for index in range(start - 1, end):
            chosen[index] = None
    return list(chosen)


def _signed(doc, data):
    if doc.xref_get_key(doc.pdf_catalog(), "Perms/DocMDP")[0] != "null":
        return True
    # Una firma puede existir sin widget visible, incluso en una revisión previa.
    if re.search(rb"/ByteRange\s*\[\s*0\s+\d+\s+\d+\s+\d+\s*\]", data):
        return True
    if doc.is_form_pdf:
        for page in doc:
            for field in page.widgets():
                # Un campo de firma aún vacío también puede tener SigFlags=3.
                if field.field_type == fitz.PDF_WIDGET_TYPE_SIGNATURE and field.is_signed:
                    return True
    return False


@contextmanager
def _open(data, password="", *, additional=False, compare=False):
    if not data or not isinstance(data, bytes) or b"%PDF-" not in data[:1024]:
        raise ValueError("Elige un segundo PDF válido." if additional else "El archivo no es un PDF válido.")
    try:
        doc = fitz.open("pdf", data)
    except (RuntimeError, ValueError) as exc:
        raise ValueError("No se pudo leer el PDF. Comprueba que no esté dañado.") from exc
    with doc:
        encrypted = doc.xref_get_key(-1, "Encrypt")[0] != "null"
        if additional and encrypted:
            raise ValueError("El segundo PDF está cifrado. Usa una copia sin protección.")
        if encrypted:
            # No consultar needs_pass tras authenticate en MuPDF 1.26.
            auth = doc.authenticate(password)
            if not auth:
                raise ValueError("El PDF está cifrado. Comprueba la contraseña de apertura.")
            permission = fitz.PDF_PERM_COPY if compare else fitz.PDF_PERM_MODIFY
            if not auth & 4 and not doc.permissions & permission:
                raise ValueError("Los permisos de este PDF requieren la contraseña de propietario.")
        if not doc.page_count:
            raise ValueError("El PDF no tiene páginas.")
        if not compare and _signed(doc, data):
            raise ValueError("La operación invalidaría una firma digital. Usa una copia sin firmar.")
        yield doc, encrypted


def cleanup(doc):
    """Nivel de limpieza al guardar. El 4 compara todas las piezas entre sí: en un documento largo tarda seis veces
    más y casi no ahorra espacio."""
    return 4 if len(doc) <= 40 else 3


def _save(doc, password, encrypted, *, new_password=None, compress=False):
    params = dict(garbage=4 if compress else cleanup(doc), deflate=True, encryption=fitz.PDF_ENCRYPT_KEEP)
    if compress:
        params.update(deflate_images=True, deflate_fonts=True, use_objstms=1)
    if new_password is not None:
        if encrypted:
            raise ValueError("El PDF ya está cifrado. Se conserva su contraseña actual.")
        if (not isinstance(new_password, str) or not new_password.strip() or
                "\x00" in new_password or len(new_password) > 40 or
                len(new_password.encode("utf-8")) > 127):
            raise ValueError("Escribe una contraseña de apertura de 1 a 40 caracteres.")
        params.update(encryption=fitz.PDF_ENCRYPT_AES_256, user_pw=new_password,
                      owner_pw=new_password)
    result = doc.tobytes(**params)
    if encrypted or new_password is not None:
        with fitz.open("pdf", result) as check:
            if (check.xref_get_key(-1, "Encrypt")[0] == "null" or
                    not check.authenticate(new_password or password) or
                    (encrypted and check.permissions != doc.permissions)):
                raise ValueError("No se pudo conservar la protección del PDF. El original sigue intacto.")
    return result


# Niveles de compresión: (resolución a partir de la cual se reduce, resolución final, calidad JPEG).
# El nivel 0 es la optimización de siempre; los siguientes solo se usan si se pide un tamaño máximo.
_LEVELS = ((240, 180, 85), (180, 150, 75), (150, 120, 65), (120, 96, 55), (96, 72, 45))


def limit_bytes(options):
    """Tamaño máximo pedido para comprimir, en bytes. 0 significa sin límite."""
    value = options.get("targetMb")
    if value in (None, 0, False):
        return 0
    if type(value) not in (int, float) or not .2 <= value <= 200:
        raise ValueError("El tamaño máximo debe estar entre 0,2 y 200 MB.")
    return int(value * 1048576)


def _compress(doc, password, encrypted, level):
    # rewrite_images puede perder referencias a fuentes al conservar
    # el cifrado en MuPDF 1.26. En estos archivos solo se usa Deflate.
    if not encrypted and any(doc.get_page_images(i) for i in range(len(doc))):
        threshold, target, quality = _LEVELS[level]
        doc.rewrite_images(dpi_threshold=threshold, dpi_target=target, quality=quality, bitonal=False)
    return _save(doc, password, encrypted, compress=True)


def _number(page, label, position):
    w, h = page.rect.width, page.rect.height
    unit = fitz.get_text_length(label, fontname="helv", fontsize=1)
    size = min(10.5, .1 * h, .8 * w / unit)
    margin = min(32, w * .07)
    length = unit * size
    x = {"left": margin, "center": (w - length) / 2, "right": w - margin - length}[position]
    origin = fitz.Point(x, h - min(22, h * .075)) * page.derotation_matrix
    page.wrap_contents()
    page.insert_text(origin, label, fontname="helv", fontsize=size, rotate=page.rotation,
                     color=(.18, .22, .28))


def _watermark(page, text, opacity, font):
    w, h = page.rect.width, page.rect.height
    angle = 30
    s, c = sin(radians(angle)), cos(radians(angle))
    length = font.text_length(text, fontsize=1)
    height = font.ascender - font.descender
    size = min(.17 * min(w, h), .8 * w / (length * c + height * s),
               .8 * h / (length * s + height * c))
    baseline = fitz.Point((w - length * size) / 2, (h + size * (font.ascender + font.descender)) / 2)
    turn = (fitz.Matrix(1, 0, 0, 1, -w / 2, -h / 2) * fitz.Matrix(-angle) *
            fitz.Matrix(1, 0, 0, 1, w / 2, h / 2))
    # Aplicar la diagonal sobre las coordenadas visibles y compensar el
    # desplazamiento adicional de TextWriter en páginas recortadas.
    inverse, rotation = page.derotation_matrix, page.rotation
    if rotation:
        page.set_rotation(0)
    try:
        page.wrap_contents()
        writer = fitz.TextWriter(page.rect, color=(.22, .27, .37))
        writer.append(baseline, text, font=font, fontsize=size)
        crop = page.cropbox_position
        offset = fitz.Matrix(1, 0, 0, 1, -crop.x, -crop.y - page.mediabox.y0)
        matrix = writer.ctm * turn * inverse * ~page.transformation_matrix * offset
        writer.write_text(page, opacity=opacity, matrix=matrix)
    finally:
        if rotation:
            page.set_rotation(rotation)


def _lines(doc, index):
    if index >= doc.page_count:
        return []
    raw = doc[index].get_text("text", sort=True)
    return [normalize("NFC", " ".join(line.split())) for line in raw.splitlines() if line.strip()]


def _compare(original, other):
    """Las adiciones corresponden al segundo PDF. Se ignoran espacios de maquetación."""
    result = {"pages": [], "total": 0, "truncated": False}
    remaining = 180_000
    for i in range(max(len(original), len(other))):
        old, new = _lines(original, i), _lines(other, i)
        if old == new and i < min(len(original), len(other)):
            continue
        result["total"] += 1
        if remaining <= 0 or len(result["pages"]) >= 250:
            result["truncated"] = True
            continue
        changes = {"number": i + 1, "added": [], "removed": []}
        result["pages"].append(changes)
        for op, a, b, c, d in SequenceMatcher(None, old, new).get_opcodes():
            if op == "equal":
                continue
            for kind, lines, start, end in (("removed", old, a, b), ("added", new, c, d)):
                for index in range(start, end):
                    if remaining <= 0 or len(changes[kind]) >= 100:
                        result["truncated"] = True
                        break
                    line = lines[index]
                    limit = min(remaining, 1200)
                    if len(line) > limit:
                        line = line[:limit - 1] + "…"
                        result["truncated"] = True
                    changes[kind].append(line)
                    remaining -= len(line)
    return result


# Datos personales frecuentes. Cada patrón se busca en el texto de cada página y luego se localiza en ella.
PRESETS = {
    "dni": r"(?<!\d)\d{8}(?!\d)",
    "correo": r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+",
    "telefono": r"(?<!\d)(?:\+?51[ -]?)?9\d{2}[ -]?\d{3}[ -]?\d{3}(?!\d)",
    "ruc": r"(?<!\d)(?:10|15|17|20)\d{9}(?!\d)",
    "tarjeta": r"(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)",
}
MAX_AREAS, MAX_TERMS = 500, 60


def _redaction_request(options, count):
    """Valida y normaliza lo que pide el cliente: recuadros por página, frases y tipos de dato."""
    areas = options.get("areas", [])
    terms = options.get("terms", [])
    presets = options.get("presets", [])
    if not all(isinstance(v, list) for v in (areas, terms, presets)):
        raise ValueError("Opciones de censura incorrectas.")
    if len(areas) > MAX_AREAS or len(terms) > MAX_TERMS:
        raise ValueError("Hay demasiados recuadros o frases para censurar de una vez.")
    by_page = {}
    for area in areas:
        if not isinstance(area, dict):
            raise ValueError("Opciones de censura incorrectas.")
        page, x, y, w, h = (area.get(k) for k in ("page", "x", "y", "w", "h"))
        if type(page) is not int or not 0 <= page < count:
            raise ValueError("Un recuadro apunta a una página que no existe.")
        if not all(type(v) in (int, float) and abs(v) < 1e6 for v in (x, y, w, h)) or w <= 0 or h <= 0:
            raise ValueError("Un recuadro de censura no es válido.")
        by_page.setdefault(page, []).append(fitz.Rect(x, y, x + w, y + h))
    clean = []
    for term in terms:
        if not isinstance(term, str):
            raise ValueError("Escribe las frases como texto.")
        term = " ".join(term.split())
        if term:
            if len(term) > 200:
                raise ValueError("Cada frase puede tener hasta 200 caracteres.")
            clean.append(term)
    if any(p not in PRESETS for p in presets):
        raise ValueError("Tipo de dato desconocido.")
    return by_page, clean, list(dict.fromkeys(presets))


def _redact(doc, options):
    """Borra de verdad el texto y los píxeles bajo los recuadros y las coincidencias. Devuelve cuántas zonas."""
    by_page, terms, presets = _redaction_request(options, len(doc))
    total = 0
    for page in doc:
        # Recuadros dibujados: vienen en la página tal como se ve; hay que llevarlos a la página sin girar.
        shown = by_page.get(page.number, [])
        marks = [fitz.Rect(r * page.derotation_matrix) for r in shown]
        if terms or presets:
            text = page.get_text("text")
            needles = list(terms)
            for name in presets:
                needles += [" ".join(m.group().split()) for m in re.finditer(PRESETS[name], text)]
            # Las coincidencias de búsqueda ya están en la página sin girar.
            for needle in dict.fromkeys(needles):
                marks += page.search_for(needle)
        marks = [r + (-1, -1, 1, 1) for r in marks if not r.is_empty]
        if not marks:
            continue
        # Un comentario o un campo bajo la zona podría contener justo el dato que se quiere ocultar.
        for annot in list(page.annots()):
            if annot.type[0] not in (fitz.PDF_ANNOT_REDACT, fitz.PDF_ANNOT_LINK) and any(
                    annot.rect.intersects(r) for r in marks):
                page.delete_annot(annot)
        if doc.is_form_pdf:
            for field in list(page.widgets()):
                if any(field.rect.intersects(r) for r in marks):
                    page.delete_widget(field)
        for r in marks:
            page.add_redact_annot(r, fill=(0, 0, 0))
        page.apply_redactions(images=fitz.PDF_REDACT_IMAGE_PIXELS,
                              graphics=fitz.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,
                              text=fitz.PDF_REDACT_TEXT_REMOVE)
        total += len(marks)
    if total:
        # Título, autor o miniaturas podrían repetir lo censurado.
        doc.set_metadata({})
        doc.del_xml_metadata()
    return total


BATCH_MAX = 300
BATCH_BYTES = 400 * 1024 * 1024
_YES = {"si", "sí", "x", "1", "true", "verdadero", "yes", "y", "marcado", "✓"}


def _row_value(info, raw):
    """Texto de una celda traducido a lo que admite ese tipo de campo."""
    text = ("" if raw is None else str(raw)).replace("\x00", "").strip()
    kind = info["kind"]
    if kind == "checkbox":
        on = [o for o in info["options"] if o != "Off"]
        return (on[0] if on else "Yes") if text.casefold() in _YES else "Off"
    if kind in ("combo", "list", "radio"):
        if not text:
            return ""
        for option in info["options"]:
            if option.casefold() == text.casefold():
                return option
        if info["editable"]:
            return text
        raise ValueError(f"“{text}” no es una opción de “{info['label']}”.")
    if not info["multiline"]:
        text = " ".join(text.split())
    return text


def _fill_row(doc, row, number):
    for page in doc:
        infos = [i for i in forms_pdf.extract(page) if i["name"] in row and not i["readOnly"]]
        if not infos:
            continue
        try:
            forms_pdf.apply(page, {i["id"]: _row_value(i, row[i["name"]]) for i in infos})
        except ValueError as exc:
            raise ValueError(f"Fila {number}: {exc}") from None


def _file_name(raw, number, used):
    name = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', " ", raw if isinstance(raw, str) else "")
    name = " ".join(name.split()).strip(" .")[:80] or f"{number:03d}"
    candidate, extra = name, 1
    while candidate.casefold() in used:
        extra += 1
        candidate = f"{name} ({extra})"
    used.add(candidate.casefold())
    return candidate + ".pdf"


def _batch(doc, data, encrypted, options):
    """Rellena el formulario una vez por fila y devuelve un ZIP con un PDF por fila, o un solo PDF."""
    rows, mode, names = options.get("rows"), options.get("mode", "zip"), options.get("names")
    flatten = options.get("flatten", True)
    if not isinstance(rows, list) or not rows or not all(isinstance(r, dict) for r in rows):
        raise ValueError("La lista no tiene filas.")
    if len(rows) > BATCH_MAX:
        raise ValueError(f"La lista tiene {len(rows)} filas; el máximo por lote es {BATCH_MAX}.")
    if mode not in ("zip", "single") or not isinstance(flatten, bool):
        raise ValueError("Opciones de lote incorrectas.")
    if names is not None and (not isinstance(names, list) or len(names) != len(rows)):
        raise ValueError("Opciones de lote incorrectas.")
    if encrypted:
        raise ValueError("Quita la protección del PDF antes de generar el lote.")
    if not doc.is_form_pdf:
        raise ValueError("Este PDF no tiene campos de formulario. Créalos en Estructura › Formularios.")
    parts = []
    for number, row in enumerate(rows, 1):
        with fitz.open("pdf", data) as copy:
            _fill_row(copy, row, number)
            # Varias filas en un solo PDF compartirían los mismos campos: se dejan como texto fijo.
            if flatten or mode == "single":
                copy.bake(annots=False, widgets=True)
            parts.append(copy.tobytes(garbage=3, deflate=True))
        if sum(len(part) for part in parts) > BATCH_BYTES:
            raise ValueError("El lote pesaría demasiado. Genera menos filas por vez.")
    if mode == "single":
        with fitz.open() as merged:
            for part in parts:
                with fitz.open("pdf", part) as one:
                    merged.insert_pdf(one)
            return merged.tobytes(garbage=3, deflate=True)
    buffer, used = io.BytesIO(), set()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_STORED) as archive:
        for number, part in enumerate(parts, 1):
            archive.writestr(_file_name(names[number - 1] if names else "", number, used), part)
    return buffer.getvalue()


# Sello del plan gratis: los mismos trazos que usa la versión web (src/mobile/backend.ts).
# Va dibujado dentro de la página, no como imagen ni texto, para que no se pueda seleccionar y borrar.
SELLO = Path(__file__).resolve().parent / "assets" / "sello-willay.txt"
SELLO_OPACIDAD = .42


def _sello(doc, page, trazos):
    """Dibuja el sello redondo en la esquina inferior derecha, tal como se ve la página."""
    w, h = page.rect.width, page.rect.height
    escala = min(1.6, max(.5, min(w, h) / 595))
    lado, margen = 60 * escala, 20 * escala
    page.wrap_contents()
    tinta = page._set_opacity(CA=SELLO_OPACIDAD, ca=SELLO_OPACIDAD)
    # De las coordenadas del dibujo (120 × 120) a las del PDF, respetando giro y recorte
    m = (fitz.Matrix(lado / 120, 0, 0, -lado / 120, w - margen - lado, h - margen) *
         page.derotation_matrix * ~page.transformation_matrix)
    cm = " ".join(f"{v:.5f}" for v in m)
    xref = doc.get_new_xref()
    doc.update_object(xref, "<<>>")
    doc.update_stream(xref, f"q /{tinta} gs {cm} cm\n{trazos}Q\n".encode("ascii"))
    contenidos = " ".join(f"{x} 0 R" for x in (*page.get_contents(), xref))
    doc.xref_set_key(page.xref, "Contents", f"[{contenidos}]")


def stamp(data: bytes, text: str, password: str = "") -> bytes:
    """Sello del plan gratis en todas las páginas de una copia que se va a descargar."""
    if not isinstance(text, str) or not 0 < len(text.strip()) <= 100:
        raise ValueError("Marca de agua incorrecta.")
    with fitz.open("pdf", data) as doc:
        if doc.needs_pass and not doc.authenticate(password):
            raise ValueError("No se pudo abrir el PDF para añadir la marca de agua.")
        trazos = SELLO.read_text(encoding="ascii")
        for page in doc:
            _sello(doc, page, trazos)
        return doc.tobytes(garbage=3, deflate=True, encryption=fitz.PDF_ENCRYPT_KEEP)


def process(data: bytes, action: str, options: dict, extra: bytes | None = None,
            password: str = "", report: dict | None = None) -> bytes | dict:
    """Genera un PDF o, para compare, las diferencias textuales por página.

    `report` es opcional: las acciones que cuentan algo (como redact) lo dejan ahí."""
    if not isinstance(options, dict):
        raise ValueError("Opciones de documento incorrectas.")
    compare = action == "compare"
    with _open(data, password, compare=compare) as (doc, encrypted):
        if action in ("merge", "compare"):
            with _open(extra, additional=True, compare=compare) as (other, _):
                if compare:
                    return _compare(doc, other)
                doc.insert_pdf(other)
        elif action == "protect":
            return _save(doc, password, encrypted, new_password=options.get("password") or "")
        elif action == "batch":
            return _batch(doc, data, encrypted, options)
        elif action == "redact":
            count = _redact(doc, options)
            if report is not None:
                report["redacted"] = count
            if not count:
                return data
            return _save(doc, password, encrypted)
        elif action == "compress":
            limit = limit_bytes(options)
            if limit and len(data) <= limit:
                return data  # ya cabe: no hace falta perder calidad
            compact = _compress(doc, password, encrypted, 0)
            if limit and not encrypted:
                # Cada nivel parte del original, nunca de una copia ya comprimida.
                for level in range(1, len(_LEVELS)):
                    if len(compact) <= limit:
                        break
                    with _open(data, password) as (again, _):
                        smaller = _compress(again, password, encrypted, level)
                    if len(smaller) < len(compact):
                        compact = smaller
            return compact if len(compact) < len(data) else data
        elif action in ("extract", "rotate", "number", "watermark"):
            indices = _selection(options.get("range", ""), len(doc))
            if action == "extract":
                if indices == list(range(len(doc))):
                    return data
                # select() elimina el árbol AcroForm en MuPDF 1.26. Copiar las
                # páginas restaura los campos solo en el documento de destino.
                if doc.is_form_pdf:
                    if encrypted:
                        raise ValueError("No se pueden extraer páginas de este formulario sin perder su cifrado.")
                    with fitz.open() as selected:
                        for i in indices:
                            selected.insert_pdf(doc, from_page=i, to_page=i)
                        return _save(selected, "", False)
                doc.select(indices)
            elif action == "rotate":
                degrees = options.get("degrees")
                if type(degrees) is not int or degrees % 90:
                    raise ValueError("El giro debe ser un múltiplo entero de 90 grados.")
                for i in indices:
                    page = doc[i]
                    page.set_rotation((page.rotation + degrees) % 360)
            elif action == "number":
                start, position = options.get("start", 1), options.get("position", "center")
                if type(start) is not int or position not in ("left", "center", "right"):
                    raise ValueError("Indica un número entero y una posición de pie de página.")
                for n, i in enumerate(indices, start):
                    _number(doc[i], str(n), position)
            else:
                text, opacity = options.get("text"), options.get("opacity", .2)
                if not isinstance(text, str) or not text.strip():
                    raise ValueError("Escribe el texto de la marca de agua.")
                if not isinstance(opacity, (float, int)) or not .05 <= opacity <= .8:
                    raise ValueError("La opacidad debe estar entre el 5 % y el 80 %.")
                text = normalize("NFC", " ".join(text.split()))
                font = fitz.Font("hebo")
                for i in indices:
                    _watermark(doc[i], text, opacity, font)
        else:
            raise ValueError("Operación de PDF no reconocida.")
        return _save(doc, password, encrypted)


# Pasos que admite un flujo guardado. Mismas reglas que `flow` en src/mobile/backend.ts.
FLOW_STEPS = ("watermark", "number", "compress", "protect")


def flow(data: bytes, options: dict, extras=(), password: str = "") -> bytes:
    """Aplica varios pasos seguidos a una copia: une los `extras` (nombre, bytes) y luego cada paso en orden."""
    steps = options.get("steps") if isinstance(options, dict) else None
    if not isinstance(steps, list) or not all(
            isinstance(step, dict) and step.get("action") in FLOW_STEPS for step in steps):
        raise ValueError("Pasos del flujo incorrectos.")
    for name, extra in extras:
        try:
            data = process(data, "merge", {}, extra, password)
        except ValueError as exc:
            raise ValueError(f"{name}: {exc}") from None
    marca = options.get("marca")
    for step in steps:
        if step["action"] == "protect" and marca:
            data, marca = stamp(data, marca, password), ""
        data = process(data, step["action"], step, None, password)
        if step["action"] == "protect":
            password = step["password"]
    return stamp(data, marca, password) if marca else data
