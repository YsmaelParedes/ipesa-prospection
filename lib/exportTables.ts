/**
 * Cómo se ven los Excel de Matices: una hoja con su tabla a partir de sus
 * columnas (`tableSheet`). Hay dos presentaciones:
 *  · Reporte (con `title`): título, qué se está viendo, los totales arriba (se
 *    recalculan al filtrar) y la tabla. Para leer e imprimir.
 *  · Datos (sin `title`): los encabezados en la fila 1 y nada más. Para lo que
 *    se vuelve a subir a Matices o a otro sistema (Contactos, Productos).
 */
import { colName, sheetRef, type Cell, type Rule, type Sheet, type Style } from './workbook'
import type { Chart } from './workbookCharts'
import { textWidth } from './workbookXml'

/* ── Colores (los de app/globals.css) ─────────────────────────────────────── */
export const INK = '131313'
export const MUTED = '6B6B6A'
export const PAPER = 'F4F4F5'
export const LINE = 'E4E4E6'
const WHITE = 'FFFFFF'
export const BAR = '9AA6EC'
export const UP = '1E7A3C'
export const DOWN = 'C2071E'
/** Franjas de pintura: la firma de la marca (--spectrum). */
const SPECTRUM: [number, string][] = [[0, 'E2E415'], [0.16, 'A2CF6B'], [0.33, '4EC39C'], [0.5, '00BBD9'], [0.75, 'E51585'], [1, 'FD0B2B']]

export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'muted'
const TONES: Record<Tone, { color: string; fill: string }> = {
  ok: { color: UP, fill: 'E5F6E9' }, warn: { color: '8A5F00', fill: 'FFF4D4' }, danger: { color: DOWN, fill: 'FFE9EC' },
  info: { color: '006E87', fill: 'DFF6FB' }, muted: { color: MUTED, fill: 'EFEFF1' },
}

/* ── Columnas ─────────────────────────────────────────────────────────────── */
/**
 * code: número que es texto (teléfono, SKU, C.P.): conserva sus ceros; note:
 * texto largo, en varios renglones; date «AAAA-MM-DD» y datetime
 * «AAAA-MM-DDTHH:MM» (ya en la hora de la tienda) quedan como fechas de Excel;
 * percent: fracción (0.16 = 16 %).
 */
export type Kind = 'text' | 'code' | 'note' | 'int' | 'number' | 'money' | 'percent' | 'change' | 'date' | 'day' | 'datetime'
export const FORMATS = {
  int: '#,##0', number: '#,##0.###', money: '"$"#,##0.00', wholeMoney: '"$"#,##0', percent: '0%', change: '"▲ "0%;"▼ "0%;"Igual"',
  // [$-80A]: los meses en español aunque Excel esté en otro idioma
  date: '[$-80A]d mmm yyyy', day: '[$-80A]ddd d mmm yyyy', datetime: '[$-80A]d mmm yyyy, hh:mm',
} as const
const FORMAT_OF: Partial<Record<Kind, string>> = { ...FORMATS, code: '@' }

type Value = string | number | null | undefined
/** Dónde quedó la tabla, para escribir fórmulas: `cell('Monto')` es la de este renglón. */
type Place = { cell: (header: string) => string; range: (header: string) => string }
export type Column<T> = {
  header: string
  kind?: Kind
  value: (row: T) => Value
  /** Fórmula del renglón (sin «=»); `value` es su resultado. */
  formula?: (at: Place, row: T) => string
  /** Total de arriba: la suma de lo que se ve al filtrar, o un valor fijo. */
  total?: 'sum' | { value: Value }
  /** Barra dentro de la celda (en porcentajes, llena es el 100 %). */
  bar?: boolean
  /** Color según lo que dice («Aceptada» en verde). */
  tones?: Record<string, Tone>
  /** Texto en gris: un dato de apoyo. */
  soft?: boolean
  /** Aviso al pararse en la celda y, con `options`, lista para elegir. */
  help?: { title: string; text: string; options?: string[]; strict?: string }
}

/** Día 1 de Excel: 1 de enero de 1900 (y contó un 29 de febrero que no existió). */
const EPOCH = 25569
/** «2026-12-22» o «2026-12-22T14:05» → número de fecha de Excel; null si no es fecha. */
export function serial(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(iso)
  if (!m || Number(m[1]) < 1901) return null
  const [y, mo, d, h, mi] = m.slice(1).map(x => Number(x ?? 0))
  const ms = Date.UTC(y, mo - 1, d, h, mi)
  return Number.isNaN(ms) ? null : ms / 86_400_000 + EPOCH
}
const isDate = (k: Kind) => k === 'date' || k === 'day' || k === 'datetime'
/** El valor como va en la celda: una fecha que no se entiende se queda como texto. */
function cellValue(kind: Kind, v: Value): string | number | null {
  if (v === null || v === undefined || v === '') return null
  if (isDate(kind) && typeof v === 'string') return serial(v) ?? v
  return kind === 'code' ? String(v) : v
}

/* ── Anchos y altos ───────────────────────────────────────────────────────── */
const whole = (n: number, decimals: number) => n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
function valueWidth(kind: Kind, v: string | number | null): number {
  if (v === null) return 0
  if (kind === 'date') return 11.5
  if (kind === 'day') return 15
  if (kind === 'datetime') return 18
  if (typeof v === 'number') return kind === 'money' ? whole(v, 2).length + 2 : kind === 'percent' || kind === 'change' ? 8 : whole(v, 0).length + (Number.isInteger(v) ? 1 : 5)
  return Math.max(...v.split('\n').map(textWidth)) + 1.5
}
const MAX_WIDTH = 42
/** Lo que ocupa la sangría que separa el texto de la orilla de su celda. */
const INDENT = 1.4
const NOTE_WIDTH = 46
/** El botón del filtro, a la derecha del encabezado. */
const BUTTON = 3
/** Un encabezado en un solo renglón (va en negritas). */
const oneLine = (h: string) => textWidth(h) * 1.08
/** Lo mínimo para un encabezado: si es largo, va en dos renglones. */
const headerWidth = (h: string) => {
  const words = h.split(' ')
  return Math.max(...words.map(oneLine), words.length > 1 ? oneLine(h) / 2 + 1 : 0) + BUTTON + INDENT
}
const ROW = 20
const NOTE_LINES = 5
/** Cuántos renglones ocupa una nota en su columna. */
const noteLines = (v: string | number | null, width: number) => (typeof v === 'string'
  ? v.split('\n').reduce((n, p) => n + Math.max(1, Math.ceil(textWidth(p) / (width - 1 - INDENT))), 0) : 1)
/** Alto del renglón para que se lea su nota más larga (hasta NOTE_LINES; lo demás, al abrir la celda). */
const noteHeight = (lines: number) => (lines <= 1 ? ROW : Math.min(lines, NOTE_LINES) * 13 + 7)

/* ── Partes que comparten todas las hojas de reporte ──────────────────────── */
const mix = (a: string, b: string, t: number) => [0, 2, 4].map(i => {
  const [x, y] = [a, b].map(c => parseInt(c.slice(i, i + 2), 16))
  return Math.round(x + (y - x) * t).toString(16).padStart(2, '0')
}).join('').toUpperCase()
function spectrumAt(t: number): string {
  const i = Math.max(1, SPECTRUM.findIndex(([p]) => p >= t))
  const [[p0, c0], [p1, c1]] = [SPECTRUM[i - 1], SPECTRUM[i]]
  return mix(c0, c1, (t - p0) / (p1 - p0))
}
/** La franja de colores de hasta arriba, seguida de una columna a otra según su ancho. */
export function spectrumRow(widths: number[]): Sheet['rows'][number] {
  const total = widths.reduce((a, b) => a + b, 0)
  let x = 0
  return { h: 5, cells: widths.map(w => { const from = spectrumAt(x / total); x += w; return { s: { fill: { from, to: spectrumAt(Math.min(1, x / total)) } } } }) }
}
export const TITLE: Style = { bold: true, size: 16, v: 'center' }
export const SUBTITLE: Style = { color: MUTED, size: 9, v: 'center' }
const HEADER: Style = { bold: true, size: 9, color: WHITE, fill: INK, v: 'center', wrap: true }
const TOTAL: Style = { bold: true, fill: PAPER, v: 'center', top: { color: LINE } }

/** Dónde empieza la tabla de un reporte: franja, título, qué se ve, totales y encabezados. */
const HEADER_ROW = 5

export type SheetTable = {
  sheet: Sheet
  /** Las celdas de una columna, con su hoja: 'Por zona'!$B$6:$B$12 (`limit`: solo las primeras). */
  range: (header: string, limit?: number) => string
}

type TableOptions<T> = {
  /** Con título es un reporte; sin él, solo los datos desde la fila 1. */
  title?: string
  /** Qué se está viendo: tienda, periodo y filtros. */
  note?: string
  /** Cómo se llama cada renglón, para contarlos arriba («Cotizaciones: 128»). */
  countLabel?: string
  /** Etiqueta fija de los totales (cuando no salen de sumar la tabla). */
  totalLabel?: string
  /** Columnas que no se mueven al deslizar. */
  fixed?: number
  /** Qué decir si no hay nada (solo reportes). */
  empty?: string
  /** Gráfica de barras a la derecha: la primera columna contra `value`. */
  chart?: { title: string; value: string }
  /** Renglones en blanco debajo que también llevan las listas para elegir. */
  spare?: number
  portrait?: boolean
  tabColor?: string
}

/** Lo más que se dibuja en una gráfica de barras. */
export const TOP_BARS = 10
export const barsHeight = (n: number) => 58 + Math.max(2, n) * 26

/** Una hoja con su tabla. */
export function tableSheet<T>(name: string, columns: readonly Column<T>[], rows: readonly T[], opts: TableOptions<T> = {}): SheetTable {
  const report = !!opts.title
  const header = report ? HEADER_ROW : 1
  const first = header + 1, last = header + Math.max(1, rows.length)
  const kinds = columns.map(c => c.kind ?? 'text')
  const letter = (h: string) => {
    const i = columns.findIndex(c => c.header === h)
    if (i < 0) throw new Error(`Columna desconocida: ${h}`)
    return colName(i + 1)
  }
  const col = (i: number) => `${colName(i + 1)}${first}:${colName(i + 1)}${last}`

  const values = rows.map(r => columns.map((c, i) => cellValue(kinds[i], c.value(r))))
  const totalOf = columns.map((c, i) => (c.total === 'sum' ? Math.round(values.reduce((n, r) => n + (Number(r[i]) || 0), 0) * 100) / 100
    : c.total ? cellValue(kinds[i], c.total.value) : null))
  const widths = columns.map((c, i) => {
    // Los totales van en negritas: ocupan un poco más
    let w = Math.max(headerWidth(c.header), valueWidth(kinds[i], totalOf[i]) * 1.1)
    for (const r of values) { const x = valueWidth(kinds[i], r[i]); if (x > w) w = x }
    // Si el encabezado cabe justo en un renglón, el botón del filtro lo taparía
    if (oneLine(c.header) <= w) w = Math.max(w, oneLine(c.header) + BUTTON)
    return Math.round((Math.min(w, kinds[i] === 'note' ? NOTE_WIDTH : MAX_WIDTH) + INDENT) * 10) / 10
  })

  // Un estilo por columna: las celdas lo comparten
  const styles = columns.map((c, i): Style => {
    const k = kinds[i]
    const left = k === 'text' || k === 'code' || k === 'note' || isDate(k)
    return {
      v: 'center', h: left ? 'left' : 'right', indent: 1, bottom: { color: LINE },
      ...(FORMAT_OF[k] ? { format: FORMAT_OF[k] } : {}), ...(k === 'note' ? { wrap: true } : {}), ...(c.soft ? { color: MUTED } : {}),
    }
  })
  // Una nota que no cabe completa se lee desde el principio, no desde en medio
  const cut = styles.map((s): Style => ({ ...s, v: 'top' }))
  const place = (row: number): Place => ({ cell: h => `${letter(h)}${row}`, range: h => { const x = letter(h); return `$${x}$${first}:$${x}$${last}` } })

  // A la derecha, el botón del filtro taparía el final del encabezado: va más adentro
  const headers = columns.map((c, i): Cell => ({ v: c.header, s: { ...HEADER, h: styles[i].h, indent: styles[i].h === 'right' ? 2 : 1 } }))
  const body: Sheet['rows'] = values.map((r, n) => {
    const lines = r.map((v, i) => (kinds[i] === 'note' ? noteLines(v, widths[i]) : 1))
    return {
      h: noteHeight(Math.max(...lines)),
      cells: r.map((v, i) => ({ v, s: lines[i] > NOTE_LINES ? cut[i] : styles[i], ...(columns[i].formula ? { f: columns[i].formula(place(first + n), rows[n]) } : {}) })),
    }
  })
  if (!rows.length && report) body.push({ h: 26, cells: [{ v: opts.empty ?? 'Sin registros.', s: SUBTITLE }] })

  const chart = opts.chart && rows.length > 1 ? barsChart(name, columns, rows, opts.chart, { row: header, col: columns.length + 2 }) : null
  const range = (h: string, limit?: number) => {
    const x = letter(h)
    return `${sheetRef(name)}!$${x}$${first}:$${x}$${limit ? Math.min(last, header + limit) : last}`
  }

  const totals = columns.some(c => c.total) && rows.length > 0
  const totalRow = (): Cell[] => columns.map((c, i) => {
    const s: Style = { ...TOTAL, h: styles[i].h, indent: 1, ...(FORMAT_OF[kinds[i]] ? { format: FORMAT_OF[kinds[i]] } : {}) }
    if (c.total === 'sum') return { f: `SUBTOTAL(109,${col(i)})`, v: totalOf[i], s }
    if (c.total) return { v: totalOf[i], s }
    if (i > 0) return { s }
    const label: Style = { ...TOTAL, h: 'left', indent: 1 }
    return opts.totalLabel ? { v: opts.totalLabel, s: label }
      : { f: `"${opts.countLabel ?? 'Total'}: "&TEXT(SUBTOTAL(103,${col(0)}),"#,##0")`, v: `${opts.countLabel ?? 'Total'}: ${whole(rows.length, 0)}`, s: label }
  })
  const wraps = columns.some((c, i) => oneLine(c.header) > widths[i] - INDENT)
  const top: Sheet['rows'] = report ? [
    // La franja cubre lo que ocupa la tabla (y nunca queda más corta que el título)
    spectrumRow(widths),
    { h: 30, cells: [{ v: opts.title, s: TITLE }] },
    { h: 18, cells: [{ v: opts.note, s: SUBTITLE }] },
    totals ? { h: 24, cells: totalRow() } : { h: 8, cells: [] },
  ] : []

  const rules = columns.flatMap((c, i): Rule[] => (rows.length ? [
    ...(c.bar ? [{ ref: col(i), kind: 'bar' as const, color: BAR, ...(kinds[i] === 'percent' ? { max: 1 } : {}) }] : []),
    ...Object.entries(c.tones ?? {}).map(([value, tone]) => ({ ref: col(i), kind: 'equals' as const, value, ...TONES[tone] })),
    ...(kinds[i] === 'change' ? [{ ref: col(i), kind: 'above' as const, than: 0, color: UP }, { ref: col(i), kind: 'below' as const, than: 0, color: DOWN }] : []),
  ] : []))
  const choices = columns.flatMap((c, i) => (c.help ? [{ ref: `${colName(i + 1)}${first}:${colName(i + 1)}${last + (opts.spare ?? 0)}`, ...c.help }] : []))

  return {
    range,
    sheet: {
      name, widths: chart ? [...widths, 3] : widths,
      rows: [...top, { h: wraps ? 30 : 24, cells: headers }, ...body],
      freeze: { rows: header, cols: opts.fixed ?? 0 },
      ...(rows.length ? { table: { row: header, headers: columns.map(c => c.header), count: rows.length } } : {}),
      rules, choices,
      textNumbers: rows.length ? columns.flatMap((_, i) => (kinds[i] === 'code' ? [col(i)] : [])) : [],
      ...(chart ? { charts: [chart] } : {}),
      gridLines: !report,
      ...(opts.tabColor ? { tabColor: opts.tabColor } : {}),
      print: { headerRow: header, portrait: opts.portrait },
    },
  }
}

/** Barras de una tabla: su primera columna (los nombres) contra otra. */
export function barsChart<T>(
  sheet: string, columns: readonly Column<T>[], rows: readonly T[], what: { title: string; value: string },
  at: { row: number; col: number } & Partial<Chart['at']>,
): Chart {
  const i = columns.findIndex(c => c.header === what.value)
  const n = Math.min(rows.length, TOP_BARS)
  const cells = (c: number) => `${sheetRef(sheet)}!$${colName(c + 1)}$${HEADER_ROW + 1}:$${colName(c + 1)}$${HEADER_ROW + n}`
  const names = rows.slice(0, n).map(r => String(columns[0].value(r) ?? ''))
  const nums = rows.slice(0, n).map(r => Number(columns[i].value(r)) || 0)
  return {
    kind: 'bars', title: what.title, alt: `${what.title}: ${names.map((x, k) => `${x}, ${whole(nums[k], 0)}`).join('; ')}`.slice(0, 500),
    at: { width: 480, height: barsHeight(n), ...at },
    cats: { ref: cells(0), values: names },
    series: [{ name: what.value, data: { ref: cells(i), values: nums } }],
    format: columns[i].kind === 'money' ? FORMATS.wholeMoney : FORMATS.int,
  }
}
