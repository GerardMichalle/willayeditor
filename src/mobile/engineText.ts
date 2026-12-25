import * as pdf from 'mupdf'
import type { Block } from '../model'
import { EXTRAS, extra, extraDe } from '../letras'

export const fonts = ['Arial', 'Times New Roman', 'Courier New', 'Calibri', ...EXTRAS.map((e) => e.nombre)]
export type Source = Partial<Block> &
  Pick<Block, 'id' | 'text' | 'size' | 'x' | 'y' | 'w' | 'h'> & {
    _rects?: pdf.Rect[]
    _masks?: pdf.Rect[]
    _photo?: boolean
    backgroundColor?: string
  }
export type Placement = { id: string; x: number; y: number; w: number; h: number; pixels: number[] }
type Face = { originalFont: string; font: string; bold: boolean; italic: boolean }
type Run = {
  face: Face
  size: number
  color: string
  angle: number
  x: number
  baseline: number
  letters: { char: string; start: number; end: number }[]
}
type Part = Omit<Run, 'letters'> & { text: string; spacing: number; width: number; stripes: pdf.Rect[] }

// Fuentes sin serifa habituales: su nombre manda sobre la marca "con serifa" del PDF, que muchos generadores
// ponen mal. Mismo criterio que _SIMILAR en motor.py (aquí solo hay Arial, Times y Courier).
const SANS = /dejavu|vera ?sans|open ?sans|noto ?sans|carlito|liberation ?sans|arimo|helvetica|roboto|lato|sans(?![ -]?serif)/i

/** Una fuente desconocida marcada "con serifa" cuyo ancho no es de Times pero sí de Arial. */
function sansByWidth(letters: Run['letters'], size: number) {
  const ink = letters.filter((g) => g.char.trim())
  if (ink.length < 8) return false
  const real = ink.reduce((total, g) => total + g.end - g.start, 0)
  const error = (name: string) => {
    const font = new pdf.Font(name)
    try {
      const width = ink.reduce(
        (total, g) => total + font.advanceGlyph(font.encodeCharacter(g.char.codePointAt(0)!)) * size,
        0,
      )
      return Math.abs(width - real) / real
    } finally {
      font.destroy()
    }
  }
  return real > 0 && error('Times-Roman') > 0.08 && error('Helvetica') < 0.03
}

function fontInfo(font: pdf.Font): Face {
  const name = font.getName()
  const sans = SANS.test(name) && !/dejavu ?serif/i.test(name)
  const parecida = /calibri|carlito/i.test(name)
    ? fonts[3]
    : font.isMono() || /courier|consolas/i.test(name)
      ? fonts[2]
      : !sans && (font.isSerif() || /times|georgia|cambria|serif/i.test(name))
        ? fonts[1]
        : fonts[0]
  return {
    originalFont: name,
    font: extraDe(name) ?? parecida,
    bold: font.isBold() || /bold|black/i.test(name),
    italic: font.isItalic() || /italic|oblique/i.test(name),
  }
}

function round(n: number) {
  return Math.round(n * 1000) / 1000
}

function partOf(run: Run): Part | undefined {
  const { letters, ...part } = run
  const { face } = part
  if (
    face.font === fonts[1] &&
    !face.bold &&
    !/times|georgia|cambria|serif/i.test(face.originalFont) &&
    sansByWidth(letters, part.size)
  )
    part.face = { ...face, font: fonts[0] }
  const { size, x, baseline, angle } = part
  if (!letters.length || !letters.some((g) => g.char.trim())) return
  // MuPDF sometimes inserts artificial spaces between tracked letters. Check
  // the advance of adjacent glyphs before treating these as word boundaries.
  const ink = letters.filter((g) => g.char.trim())
  const gaps = ink
    .slice(1)
    .map((g, i) => g.start - ink[i].end)
    .sort((a, b) => a - b)
  const median = gaps[gaps.length >> 1] || 0
  const tolerance = 0.02 + 0.002 * size
  const tracked =
    gaps.length >= 2 &&
    Math.abs(median) > tolerance &&
    Math.abs(median) < 0.5 * size &&
    gaps.filter((g) => Math.abs(g - median) < tolerance).length >= gaps.length * 0.8
  const spacing = tracked ? round(median) : 0
  const text = letters
    .filter((g) => !tracked || g.char.trim() || Math.abs(g.end - g.start - spacing) > tolerance)
    .map((g) => g.char)
    .join('')
    .replace(/\u00a0/g, ' ')
  const width = Math.max(0.1, ...letters.map((g) => g.end - x))
  const rotation = pdf.Matrix.rotate(angle)
  const mid = baseline - 0.32 * size
  // A narrow strip through the baseline avoids touching adjacent rows. It runs from the middle of the
  // first letter to the middle of the last one: in justified text a neighbour may overlap the ends a
  // little, and redaction removes every glyph the strip touches. Same rule as _piece in motor.py.
  const centre = (g: (typeof ink)[number]) => (g.start + g.end) / 2
  // On diagonals use individual small glyph targets instead.
  const stripes =
    angle % 90 === 0
      ? [
          pdf.Rect.transform(
            [centre(ink[0]) - 0.01, mid - 0.04 * size, centre(ink[ink.length - 1]) + 0.01, mid + 0.04 * size],
            rotation,
          ),
        ]
      : ink.map((g) => {
          const cx = (g.start + g.end) / 2,
            d = Math.max(0.015, size * 0.02)
          return pdf.Rect.transform([cx - d, mid - d, cx + d, mid + d], rotation)
        })
  return { ...part, text, width, spacing, stripes }
}

/** Si la letra de reemplazo es más ancha, junta un poco las letras para que no se parta ningún renglón. */
function fit(parts: Part[]) {
  const { face, size, spacing } = parts[0]
  // Calibri se pinta con Carlito, que mide igual que la original, y las letras incluidas son las mismas del PDF
  if (spacing || face.font === fonts[3] || extra(face.font)) return spacing
  const style = face.bold ? (face.italic ? 'BoldOblique' : 'Bold') : face.italic ? 'Oblique' : ''
  const name =
    face.font === fonts[1]
      ? 'Times-' + (face.bold ? (face.italic ? 'BoldItalic' : 'Bold') : face.italic ? 'Italic' : 'Roman')
      : (face.font === fonts[2] ? 'Courier' : 'Helvetica') + (style && '-' + style)
  const font = new pdf.Font(name)
  try {
    let tighten = 0
    for (const part of parts) {
      const letters = [...part.text]
      const width = letters.reduce(
        (total, c) => total + font.advanceGlyph(font.encodeCharacter(c.codePointAt(0)!)) * size,
        0,
      )
      if (letters.length > 1 && width > part.width * 1.015)
        tighten = Math.min(tighten, (part.width - width) / (letters.length - 1))
    }
    return round(Math.max(tighten, -0.05 * size))
  } finally {
    font.destroy()
  }
}

const anchors = { left: 0, center: 0.5, right: 1 }
function alignment(parts: Part[]) {
  const first = parts[0]
  for (const key of ['left', 'center', 'right'] as const) {
    const point = (p: Part) => p.x + anchors[key] * p.width
    const start = point(first)
    if (parts.every((p) => Math.abs(point(p) - start) < first.size * 0.18)) return key
  }
}

function joins(group: Part[], item: Part) {
  const first = group[0],
    last = group[group.length - 1]
  const gap = item.baseline - last.baseline
  return (
    first.size === item.size &&
    first.angle === item.angle &&
    first.face === item.face &&
    first.color === item.color &&
    first.spacing === item.spacing &&
    gap >= 0.98 * first.size &&
    gap <= 1.75 * first.size &&
    (group.length === 1 || Math.abs(gap - (group[1].baseline - first.baseline)) <= 0.1 * first.size) &&
    !/^\s*(?:[•●▪–-]|\d+[.)])\s+/.test(item.text) &&
    alignment([...group, item])
  )
}

export function inspect(page: pdf.PDFPage) {
  const blocks: Source[] = [],
    images: Placement[] = []
  const bounds = page.getBounds()
  const faces = new Map<number, Face>()
  let group: Part[] = [],
    line: Part[] = [],
    run: Run | undefined
  let dx = 1,
    dy = 0,
    angle = 0,
    straight = 0,
    rotated = 0,
    newBlock = false
  function finishRun() {
    if (!run) return
    const part = partOf(run)
    if (part) line.push(part)
    run = undefined
  }
  function emit(parts: Part[], right?: number) {
    if (!parts.length) return
    const first = parts[0],
      { face, size, color, angle } = first
    const spacing = fit(parts)
    const step =
      parts.length === 1
        ? 1.2 * size
        : Math.max(size, (parts[parts.length - 1].baseline - first.baseline) / (parts.length - 1))
    const align = alignment(parts) || 'left'
    const width = Math.max(...parts.map((part) => part.width)) + Math.max(1.25, size * 0.05)
    const left = first.x + (first.width - width) * anchors[align]
    const top = first.baseline - size * 0.35 - step / 2
    const [cos, sin] = pdf.Matrix.rotate(angle)
    const limit = right ?? (angle ? Infinity : bounds[2])
    blocks.push({
      ...face,
      id: angle ? 'r' + rotated++ : 't' + straight++,
      text: parts.map((p) => p.text).join('\n'),
      size,
      color,
      angle,
      letterSpacing: spacing,
      align,
      lineHeight: step / size,
      strike: false,
      underline: false,
      x: round(left * cos - top * sin),
      y: round(left * sin + top * cos),
      w: round(Math.max(1, Math.min(limit - left, width))),
      h: round(step * parts.length),
      _rects: parts.flatMap((p) => p.stripes),
    })
  }
  const list = page.toDisplayList(false)
  try {
    const text = list.toStructuredText('preserve-images')
    try {
      text.walk({
        onImageBlock([x, y, right, bottom], _transform, image) {
          try {
            if (right > x && bottom > y)
              images.push({
                id: 'im' + images.length,
                x,
                y,
                w: right - x,
                h: bottom - y,
                pixels: [image.getWidth(), image.getHeight()],
              })
          } finally {
            image.destroy()
          }
        },
        beginTextBlock() {
          newBlock = true
        },
        beginLine(_bbox, _wmode, dir) {
          angle = round((Math.atan2(dir[1], dir[0]) * 180) / Math.PI)
          if (angle === -180) angle = 180
          ;[dx, dy] = pdf.Matrix.rotate(angle)
          line = []
        },
        onChar(char, [px, py], font, height, quad, rgb) {
          let face = faces.get(font.pointer)
          if (!face) {
            face = fontInfo(font)
            faces.set(font.pointer, face)
          }
          font.destroy()
          const size = round(height)
          if (size < 0.1 || !Number.isFinite(size)) return
          const color =
            '#' +
            rgb
              .map((v) =>
                Math.round(v * 255)
                  .toString(16)
                  .padStart(2, '0'),
              )
              .join('')
          const start = px * dx + py * dy,
            baseline = py * dx - px * dy
          const end = Math.max(start, quad[2] * dx + quad[3] * dy, quad[6] * dx + quad[7] * dy)
          if (
            run &&
            (run.face !== face ||
              run.size !== size ||
              run.color !== color ||
              Math.abs(run.baseline - baseline) > size * 0.15 ||
              start - run.letters[run.letters.length - 1].end > 1.5 * size)
          )
            finishRun()
          run ??= { face, size, color, angle, x: start, baseline, letters: [] }
          run.letters.push({ char, start, end })
        },
        endLine() {
          finishRun()
          if (
            group.length &&
            (line.length !== 1 ||
              (newBlock && group[group.length - 1].width < group[0].size * 8) ||
              !joins(group, line[0]))
          ) {
            emit(group)
            group = []
          }
          if (line.length === 1) group.push(line[0])
          else line.forEach((part, i) => emit([part], line[i + 1]?.x))
          newBlock = false
        },
      })
      emit(group)
    } finally {
      text.destroy()
    }
  } finally {
    list.destroy()
  }
  const contents = page.getObject().get('Contents')
  return {
    blocks,
    images,
    hasImages: !!images.length,
    blank:
      !images.length && !blocks.length && (contents.isNull() || (contents.isArray() && !contents.length)),
  }
}
