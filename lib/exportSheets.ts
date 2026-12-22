/**
 * Qué lleva cada Excel que se descarga: sus hojas, columnas, totales y
 * gráficas. Funciones puras (tests/export-sheets.test.cjs); pedir la
 * información y guardar el archivo es de lib/exportData, y cómo se ve, de
 * lib/exportTables.
 */
import { failReason, FAILURE_KINDS, type CampaignBucket, type CampaignDetail, type CampaignRecipient, type FailureKind } from './campaignKinds'
import { templateTitle } from './campaignWizard'
import { GOAL_KEYS, GOAL_LABELS, KIND_LABELS, resultLabel, type ActivityKind, type DayCounts, type Goals } from './commercial'
import { contactColumns, type ContactSheetProfile } from './contactSheet'
import { MESES, timeInZone } from './datetime'
import {
  BAR, DOWN, FORMATS, INK, LINE, MUTED, PAPER, SUBTITLE, TITLE, UP, barsChart, barsHeight, serial, spectrumRow, tableSheet,
  type Column, type SheetTable, type Tone,
} from './exportTables'
import { STAGES, STAGE_INFO, expectedOf, isClosed, type Opportunity } from './opportunities'
import { sheetPhone } from './phone'
import { productColumns, type PriceList, type Product } from './products'
import { QUOTE_PERIOD_OPTIONS, QUOTE_VIEWS } from './quoteList'
import { STATUS_INFO, displayStatus, fmtMoney, fmtQty, isFilled, lineTotal, type QuoteDisplayStatus, type QuoteItem, type QuoteStatus } from './quotes'
import { bucketName, rangeSpan, type Bucket, type ReportFilters } from './reports'
import type { Cell, Rule, Sheet, Style } from './workbook'

type Row = Record<string, any>
/** De qué tienda es el archivo y en qué zona horaria van sus fechas. */
export type ExportStore = { name?: string; timezone?: string }

const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))
/** Un archivo se abre meses después: sus fechas siempre llevan el año. */
const WITH_YEAR = '0000'
const span = (from: string, end: string) => rangeSpan({ from, end }, WITH_YEAR)
const longDay = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
/** «Pinturas Ana · 1 al 22 dic 2026 · Descargado el 22 dic 2026 a las 14:05». */
function noteOf(store: ExportStore, now: Date, ...parts: (string | false | null | undefined)[]): string {
  const at = timeInZone(now.toISOString(), store.timezone)
  return [store.name, ...parts, `Descargado el ${longDay(at)} a las ${at.slice(11)}`].filter(Boolean).join(' · ')
}
/** Hojas de un resumen: cuántos renglones de `list` dicen lo mismo que la primera columna, y cuánto suman. */
const countOf = (list: SheetTable, header: string) => (first: string) => `COUNTIF(${list.range(header)},${first})`
const sumOf = (list: SheetTable, header: string, amount: string) => (first: string) => `SUMIF(${list.range(header)},${first},${list.range(amount)})`
const filterHint = (list: readonly unknown[]) => (list.length > 1 ? ' · Los totales cambian al filtrar' : '')
const cents = (list: readonly number[]) => Math.round(list.reduce((n, x) => n + Math.round(x * 100), 0)) / 100

/* ── Contactos y productos: datos para volver a subir ─────────────────────── */

export const contactsSheet = (contacts: readonly Row[], opts: { profile: ContactSheetProfile; timezone?: string }): Sheet =>
  tableSheet('Contactos', contactColumns(opts), contacts, { fixed: 1 }).sheet

export const productsSheet = (products: readonly Product[], lists: PriceList[], opts: { withCost: boolean }): Sheet =>
  // Las listas para elegir también sirven en los productos que se agreguen debajo
  tableSheet('Productos', productColumns(lists, opts), products, { fixed: 1, spare: 500 }).sheet

/** Cómo editar el Excel de productos y volver a subirlo. */
export const productsHelpSheet = (): Sheet => textSheet('Cómo usarlo', 'Edita tus productos y vuelve a subirlos', [
  ['1. Cambia lo que necesites', 'Precios, existencias, categorías o cualquier otro dato de la hoja Productos. Todos los precios llevan IVA.'],
  ['2. Agrega productos', 'Escríbelos en los renglones de abajo, con su nombre. Deja la clave vacía.'],
  ['3. No cambies la clave', 'Es la última columna: con ella Matices reconoce cada producto y lo actualiza en vez de duplicarlo.'],
  ['4. Sube el archivo', 'En Matices, Productos → Importar. Las columnas se reconocen solas.'],
  ['Lo que dejes vacío no se borra', 'Una celda vacía conserva lo que el producto ya tenía. Para quitar un producto, bórralo en Matices.'],
  ['Una lista de precios nueva', 'Agrega una columna que empiece con «Precio», por ejemplo «Precio Mayoreo».'],
])

/** Un texto largo va sobre varias columnas iguales, para que la franja de colores pase completa sobre él. */
const SPAN = 6
const wide = (width: number) => Array.from({ length: SPAN }, () => Math.round((width / SPAN) * 10) / 10)
const across = (v: string, s: Style): Cell[] => [{ v, s }, ...Array.from({ length: SPAN - 1 }, (): Cell => ({ s }))]

function textSheet(name: string, title: string, items: [string, string][]): Sheet {
  const widths = [34, ...wide(102)]
  return {
    name, widths, gridLines: false, print: {},
    rows: [
      spectrumRow(widths), { h: 34, cells: [{ v: title, s: TITLE }] },
      ...items.map(([head, body]) => ({ h: 32, cells: [
        { v: head, s: { bold: true, v: 'center', bottom: { color: LINE } } }, ...across(body, { color: MUTED, v: 'center', bottom: { color: LINE } }),
      ] satisfies Cell[] })),
    ],
  }
}

/* ── Reportes: Desempeño y Mi avance ──────────────────────────────────────── */

export type SellerRow = { name: string; counts: DayCounts; goals: Goals; compliance: number; prev?: DayCounts }
/** Lo que pide el Excel del reporte (la respuesta de /api/data/commercial/summary). */
export type PerformanceData = {
  scope?: 'store' | 'mine'
  from: string; end: string; prevFrom: string; prevEnd: string
  totals: DayCounts; prev: DayCounts; goals: Goals; compliance: number; prevCompliance: number
  people: SellerRow[]
  quotedOutcome?: { open: number; won: number; lost: number }
  newClients?: number; prevNewClients?: number
  series: { axis: string[]; sold: (number | null)[]; prevSold: number[]; bucket?: Bucket; activity: { start: string; count: number }[] }
  byZone: { name: string; value: number }[]
  bySegment: { name: string; value: number }[]
  options?: { sellers: { id: string; name: string }[] }
}
/** Una cotización o venta del periodo (/api/data/commercial/summary/detail). */
export type AmountItem = { client: string; seller: string; amount: number; at: string; status?: 'abierta' | 'ganada' | 'perdida' }

/** Un renglón por vendedor con su meta; arriba, el total (incluye a quien ya no está en el equipo: no es la suma). */
export function sellerColumns(team: Omit<SellerRow, 'name'>, goalLabel: string): Column<SellerRow>[] {
  return [
    { header: 'Vendedor', value: p => p.name },
    ...GOAL_KEYS.flatMap((k): Column<SellerRow>[] => [
      { header: GOAL_LABELS[k], kind: 'int', value: p => p.counts[k], total: { value: team.counts[k] } },
      { header: `Meta ${GOAL_LABELS[k].toLowerCase()}`, kind: 'int', soft: true, value: p => p.goals[k], total: { value: team.goals[k] } },
      // Correos junto a Llamadas, como en la pantalla
      ...(k === 'calls' ? [{ header: 'Correos', kind: 'int', value: p => p.counts.emails ?? 0, total: { value: team.counts.emails ?? 0 } } satisfies Column<SellerRow>] : []),
    ]),
    { header: 'Cotizado', kind: 'money', value: p => p.counts.quoted, total: { value: team.counts.quoted } },
    { header: 'Vendido', kind: 'money', value: p => p.counts.sold, total: { value: team.counts.sold } },
    { header: goalLabel, kind: 'percent', bar: true, value: p => p.compliance, total: { value: team.compliance } },
    ...(team.prev ? [
      { header: 'Vendido antes', kind: 'money', soft: true, value: p => p.prev?.sold ?? 0, total: { value: team.prev.sold } },
      {
        header: 'Cambio', kind: 'change', value: p => changeOf(p.counts.sold, p.prev?.sold ?? 0), total: { value: changeOf(team.counts.sold, team.prev.sold) },
        formula: at => `IF(${at.cell('Vendido antes')}=0,"",${at.cell('Vendido')}/${at.cell('Vendido antes')}-1)`,
      },
    ] satisfies Column<SellerRow>[] : []),
  ]
}
/** 0.14 = 14 % más que antes; vacío si antes no hubo nada con qué comparar. */
const changeOf = (now: number, before: number) => (before ? now / before - 1 : '')

/** Día por día: lo vendido ese día, sumado desde el inicio y lo que se llevaba en el periodo anterior. */
export const performanceDays = (d: Pick<PerformanceData, 'series'>) => d.series.axis.flatMap((day, i) => {
  const sum = d.series.sold[i]
  if (sum === null || sum === undefined) return []
  const before = i ? d.series.sold[i - 1] ?? 0 : 0
  return [{ day, sold: Math.round((sum - before) * 100) / 100, sum, prev: d.series.prevSold[i] ?? null }]
})

const PLACE_COLUMNS = (header: string): Column<{ name: string; value: number; share: number }>[] => [
  { header, value: z => z.name },
  { header: 'Vendido', kind: 'money', value: z => z.value, total: 'sum' },
  { header: 'Del total', kind: 'percent', bar: true, value: z => z.share, formula: at => `${at.cell('Vendido')}/SUM(${at.range('Vendido')})` },
]
function placeSheet(name: string, header: string, list: { name: string; value: number }[], note: string): SheetTable {
  const total = list.reduce((n, z) => n + z.value, 0)
  const title = `Vendido por ${header.toLowerCase()}`
  return tableSheet(name, PLACE_COLUMNS(header), list.filter(z => z.value > 0).map(z => ({ ...z, share: z.value / total })), {
    title, note, countLabel: `${header}s`, empty: 'Sin ventas en este periodo.', chart: { title, value: 'Vendido' },
  })
}

const OUTCOME: Record<NonNullable<AmountItem['status']>, string> = { abierta: 'Abierta', ganada: 'Ganada', perdida: 'Perdida' }
const OUTCOME_TONES: Record<string, Tone> = { Abierta: 'info', Ganada: 'ok', Perdida: 'danger' }
const BUCKET_HEAD: Record<Bucket, string> = { day: 'Día', week: 'Semana', month: 'Mes' }

/** El periodo que se ve en Reportes: un resumen con gráficas y el detalle en las demás hojas. */
export function performanceSheets(
  d: PerformanceData, detail: { quoted: AmountItem[]; sold: AmountItem[] },
  opts: { store: ExportStore; filters?: Pick<ReportFilters, 'sellers' | 'zone' | 'segment'>; now?: Date },
): Sheet[] {
  const { store, filters, now = new Date() } = opts
  const mine = d.scope === 'mine'
  const names = (filters?.sellers ?? []).map(id => d.options?.sellers.find(s => s.id === id)?.name).filter(Boolean)
  const note = noteOf(store, now, span(d.from, d.end),
    names.length > 0 && `Vendedor: ${names.join(', ')}`, filters?.zone && `Zona: ${filters.zone}`, filters?.segment && `Segmento: ${filters.segment}`)
  const at = (iso: string) => timeInZone(iso, store.timezone)

  const people = [...d.people].sort((a, b) => b.counts.sold - a.counts.sold || b.compliance - a.compliance)
  const columns = sellerColumns({ counts: d.totals, goals: d.goals, compliance: d.compliance, prev: d.prev }, 'Meta cumplida')
  const sellers = tableSheet('Por vendedor', columns, people, { title: 'Por vendedor', note, totalLabel: 'Total de la tienda', fixed: 1, empty: 'Aún no hay vendedores.' })

  const days = performanceDays(d)
  const byDay = tableSheet('Por día', [
    { header: 'Día', kind: 'day', value: x => x.day },
    { header: 'Vendido ese día', kind: 'money', value: x => x.sold, total: 'sum' },
    { header: 'Vendido acumulado', kind: 'money', value: x => x.sum },
    { header: 'Periodo anterior acumulado', kind: 'money', soft: true, value: x => x.prev },
  ] satisfies Column<typeof days[number]>[], days, { title: 'Vendido día por día', note, countLabel: 'Días', portrait: true })

  const bucket = d.series.bucket ?? 'day'
  const activity = tableSheet('Contactos registrados', [
    { header: BUCKET_HEAD[bucket], kind: bucket === 'day' ? 'day' : 'text', value: a => (bucket === 'day' ? a.start : bucketName(a.start, bucket, WITH_YEAR)) },
    { header: 'Contactos registrados', kind: 'int', bar: true, total: 'sum', value: a => a.count },
  ] satisfies Column<{ start: string; count: number }>[], d.series.activity, { title: 'Contactos registrados', note, totalLabel: 'Total', portrait: true })

  const zones = placeSheet('Por zona', 'Zona', d.byZone, note)
  const segments = placeSheet('Por segmento', 'Segmento', d.bySegment, note)

  const amounts = (withStatus: boolean): Column<AmountItem>[] => [
    { header: 'Fecha', kind: 'datetime', value: x => at(x.at) },
    { header: 'Cliente', value: x => x.client },
    { header: 'Vendedor', value: x => x.seller },
    { header: 'Monto', kind: 'money', value: x => x.amount, total: 'sum' },
    ...(withStatus ? [{ header: 'Estado', value: x => (x.status ? OUTCOME[x.status] : ''), tones: OUTCOME_TONES } satisfies Column<AmountItem>] : []),
  ]
  const quoted = tableSheet('Cotizaciones', amounts(true), detail.quoted, { title: 'Cotizaciones del periodo', note: note + filterHint(detail.quoted), countLabel: 'Cotizaciones', empty: 'Sin cotizaciones con monto en este periodo.', portrait: true })
  const sold = tableSheet('Ventas', amounts(false), detail.sold, { title: 'Ventas del periodo', note: note + filterHint(detail.sold), countLabel: 'Ventas', empty: 'Sin ventas en este periodo.', portrait: true })

  return [
    summarySheet(d, { note, title: mine ? 'Mi avance' : 'Reporte de desempeño', days, byDay, people, sellers: columns }),
    ...(mine ? [] : [sellers.sheet]), byDay.sheet, activity.sheet, zones.sheet, segments.sheet, quoted.sheet, sold.sheet,
  ]
}

/* La portada del reporte: seis números, las gráficas y todos los indicadores. */
type Indicator = { label: string; kind: 'int' | 'money' | 'percent'; now: number; prev?: number; goal?: number; soft?: boolean }

/** Todos los indicadores del periodo, contra el anterior y su meta. */
export const performanceIndicators = (d: Omit<PerformanceData, 'series' | 'byZone' | 'bySegment'>): Indicator[] => [
  { label: 'Meta cumplida', kind: 'percent', now: d.compliance, prev: d.prevCompliance, goal: 1 },
  ...GOAL_KEYS.map((k): Indicator => ({ label: GOAL_LABELS[k], kind: 'int', now: d.totals[k], prev: d.prev[k], goal: d.goals[k] })),
  { label: 'Correos', kind: 'int', now: d.totals.emails ?? 0, prev: d.prev.emails ?? 0 },
  ...(d.newClients === undefined ? [] : [{ label: 'Clientes nuevos', kind: 'int', now: d.newClients, prev: d.prevNewClients ?? 0 } satisfies Indicator]),
  { label: 'Vendido', kind: 'money', now: d.totals.sold, prev: d.prev.sold },
  { label: 'Cotizado', kind: 'money', now: d.totals.quoted, prev: d.prev.quoted },
  ...(d.quotedOutcome ? [
    { label: 'Por cerrar', kind: 'money', now: d.quotedOutcome.open, soft: true },
    { label: 'Ya vendido', kind: 'money', now: d.quotedOutcome.won, soft: true },
    { label: 'Perdido', kind: 'money', now: d.quotedOutcome.lost, soft: true },
  ] satisfies Indicator[] : []),
]
const CARDS = ['Meta cumplida', GOAL_LABELS.calls, GOAL_LABELS.effective, GOAL_LABELS.quotes, GOAL_LABELS.sales, 'Vendido']
/** ▲ 14 % (contra antes) y ▲ 5 pts (entre porcentajes). */
const POINTS = '"▲ "0" pts";"▼ "0" pts";"Igual"'

function summarySheet(d: PerformanceData, x: {
  title: string; note: string
  days: ReturnType<typeof performanceDays>; byDay: SheetTable
  people: SellerRow[]; sellers: Column<SellerRow>[]
}): Sheet {
  const margin = 2, each = 19.5
  const widths = [margin, each, each, each, each, each, each]
  const px = 7   // píxeles por carácter de ancho
  const full = each * 6 * px, gap = 12
  const list = performanceIndicators(d)

  // Gráficas: la línea a todo lo ancho y dos de barras debajo, si hay qué comparar
  const line = x.days.length > 1
  const sellersOn = x.people.length > 1 && x.people.some(p => p.counts.sold > 0)
  const sold = (l: { name: string; value: number }[]) => l.filter(z => z.value > 0)
  const places = ([['Por zona', 'Zona', sold(d.byZone)], ['Por segmento', 'Segmento', sold(d.bySegment)]] as const).filter(([, , l]) => l.length > 1)
  const bars = [...(sellersOn ? ['sellers' as const] : []), ...places].slice(0, 2)
  const count = (b: typeof bars[number]) => Math.min(10, b === 'sellers' ? x.people.length : b[2].length)
  const barsH = bars.length ? Math.max(...bars.map(b => barsHeight(count(b)))) : 0
  const lineH = 250, rowPx = 20
  const chartRow = 10
  const lineRows = line ? Math.ceil(lineH / rowPx) + 1 : 0
  const barRows = bars.length ? Math.ceil(barsH / rowPx) + 1 : 0
  const head = chartRow + lineRows + barRows   // título de los indicadores
  const first = head + 2
  const rowOf = (label: string) => first + list.findIndex(i => i.label === label)

  const card = (extra: Style): Style => ({ fill: PAPER, left: { color: 'FFFFFF', weight: 'medium' }, right: { color: 'FFFFFF', weight: 'medium' }, h: 'left', indent: 1, ...extra })
  const cards = CARDS.map(label => ({ i: list.find(i => i.label === label)!, row: rowOf(label) }))
  const cell = (s: Style) => (v: Cell): Cell => ({ ...v, s })
  const blank: Cell | undefined = undefined
  const change = (i: Indicator): number | string => (i.prev === undefined ? '' : i.kind === 'percent' ? Math.round((i.now - i.prev) * 1000) / 10 : changeOf(i.now, i.prev))
  const format = { int: FORMATS.int, money: FORMATS.wholeMoney, percent: FORMATS.percent }
  const headers = ['Indicador', 'Este periodo', 'Periodo anterior', 'Cambio', 'Meta', 'De la meta']
  const base: Style = { v: 'center', h: 'right', indent: 1, bottom: { color: LINE } }

  const indicators: Sheet['rows'] = list.map((i, n) => {
    const r = first + n
    const s: Style = { ...base, format: format[i.kind], ...(i.soft ? { color: MUTED } : {}) }
    return { h: 20, cells: [
      blank,
      { v: i.label, s: { ...base, h: 'left', ...(i.soft ? { color: MUTED, indent: 3 } : { bold: true }) } },
      { v: i.now, s: i.soft ? s : { ...s, bold: true } },
      { v: i.prev ?? null, s: { ...s, color: MUTED } },
      i.prev === undefined ? { s: base }
        : { f: i.kind === 'percent' ? `ROUND((C${r}-D${r})*100,1)` : `IF(D${r}=0,"",C${r}/D${r}-1)`, v: change(i), s: { ...base, format: i.kind === 'percent' ? POINTS : FORMATS.change } },
      { v: i.goal ?? null, s },
      i.goal === undefined ? { s: base } : { f: `IF(F${r}=0,"",C${r}/F${r})`, v: i.goal ? i.now / i.goal : '', s: { ...base, format: FORMATS.percent } },
    ] }
  })

  const charts: NonNullable<Sheet['charts']> = []
  if (line) {
    const axis = x.days.map(p => serial(p.day)!)
    // El periodo anterior puede ser más corto (febrero contra marzo): hasta donde alcance
    const before = x.days.map(p => p.prev).filter((v): v is number => v !== null)
    charts.push({
      kind: 'line', title: 'Vendido acumulado, día por día', at: { row: chartRow, col: 2, width: full, height: lineH, to: { row: chartRow + lineRows - 1, col: 8 } },
      alt: `Vendido acumulado del ${span(d.from, d.end)}: ${fmtMoney(d.totals.sold)}; en el periodo anterior, ${fmtMoney(d.prev.sold)}.`,
      cats: { ref: x.byDay.range('Día'), values: axis }, format: FORMATS.wholeMoney,
      series: [
        { name: span(d.from, d.end), data: { ref: x.byDay.range('Vendido acumulado'), values: x.days.map(p => p.sum) } },
        ...(before.some(v => v > 0) ? [{ name: span(d.prevFrom, d.prevEnd), previous: true, data: { ref: x.byDay.range('Periodo anterior acumulado', before.length), values: before } }] : []),
      ],
    })
  }
  bars.forEach((b, i) => {
    // Dos caben una junto a la otra: la segunda empieza a media hoja, en la columna E
    const row = chartRow + lineRows, half = bars.length > 1
    const at = { row, col: i ? 5 : 2, dx: i ? gap : 0, width: half ? full / 2 - (i ? gap : 0) : full, height: barsH, to: { row: row + barRows - 1, col: half && !i ? 5 : 8 } }
    if (b === 'sellers') charts.push(barsChart('Por vendedor', x.sellers, x.people, { title: 'Vendido por vendedor', value: 'Vendido' }, at))
    else charts.push(barsChart(b[0], PLACE_COLUMNS(b[1]), b[2].map(z => ({ ...z, share: 0 })), { title: `Vendido por ${b[1].toLowerCase()}`, value: 'Vendido' }, at))
  })

  const deltas = `B8:G8,E${first}:E${first + list.length - 1}`.split(',')
  const goals = `G${first}:G${first + GOAL_KEYS.length}`
  const rules: Rule[] = [
    ...deltas.flatMap((ref): Rule[] => [{ ref, kind: 'above', than: 0, color: UP }, { ref, kind: 'below', than: 0, color: DOWN }]),
    { ref: goals, kind: 'bar', color: BAR, max: 1 },
  ]
  return {
    name: 'Resumen', widths, gridLines: false, rules, charts, tabColor: 'E50A26',
    print: { portrait: true, onePage: true },
    rows: [
      spectrumRow(widths),
      { h: 32, cells: [blank, { v: x.title, s: { ...TITLE, size: 18 } }] },
      { h: 16, cells: [blank, { v: x.note, s: SUBTITLE }] },
      { h: 16, cells: [blank, { v: `Comparado con el periodo anterior: ${span(d.prevFrom, d.prevEnd)}`, s: SUBTITLE }] },
      { h: 8, cells: [] },
      { h: 24, cells: [blank, ...cards.map(c => cell(card({ size: 9, color: MUTED, v: 'bottom' }))({ v: c.i.label }))] },
      { h: 28, cells: [blank, ...cards.map(c => cell(card({ size: 16, bold: true, v: 'center', format: format[c.i.kind] }))({ f: `C${c.row}`, v: c.i.now }))] },
      { h: 22, cells: [blank, ...cards.map(c => cell(card({ size: 9, bold: true, v: 'top', format: c.i.kind === 'percent' ? POINTS : FORMATS.change }))({ f: `E${c.row}`, v: change(c.i) }))] },
      { h: 12, cells: [] },
      ...Array.from({ length: lineRows + barRows }, () => ({ h: 15, cells: [] })),
      { h: 26, cells: [blank, { v: 'Todos los indicadores', s: { bold: true, size: 11, v: 'center' } }] },
      { h: 24, cells: [blank, ...headers.map((h, i): Cell => ({ v: h, s: { bold: true, size: 9, color: 'FFFFFF', fill: INK, v: 'center', h: i ? 'right' : 'left', indent: 1 } }))] },
      ...indicators,
      { h: 24, cells: [blank, { v: 'Las metas se cuentan por días hábiles, de lunes a sábado.', s: SUBTITLE }] },
    ],
  }
}

/* ── Reportes: Equipo hoy ─────────────────────────────────────────────────── */

export function teamTodaySheet(
  d: { today: string; people: { name: string; day: DayCounts; goals: Goals; dayCompliance: number }[]; team: { day: DayCounts; goals: Goals; compliance: number } },
  store: ExportStore, now = new Date(),
): Sheet {
  const rows: SellerRow[] = d.people.map(p => ({ name: p.name, counts: p.day, goals: p.goals, compliance: p.dayCompliance })).sort((a, b) => b.compliance - a.compliance)
  return tableSheet('Equipo hoy', sellerColumns({ counts: d.team.day, goals: d.team.goals, compliance: d.team.compliance }, 'Meta del día'), rows, {
    title: 'Equipo hoy', note: noteOf(store, now, `Lo del ${longDay(d.today)}`), totalLabel: 'Todo el equipo', fixed: 1, empty: 'Aún no hay vendedores.',
  }).sheet
}

/* ── Oportunidades ────────────────────────────────────────────────────────── */

const STAGE_TONES: Record<string, Tone> = Object.fromEntries(STAGES.map(s =>
  [STAGE_INFO[s].one, ({ contactado: 'info', cotizacion: 'warn', ganada: 'ok', perdida: 'danger' } as const)[s]]))
const NO_SELLER = 'Sin asignar'
type Group = { name: string; count: number; amount: number; expected: number }

/** Lo que se ve en Oportunidades y, aparte, cuánto suma cada avance y cada vendedor. */
export function opportunitySheets(list: readonly Opportunity[], store: ExportStore, now = new Date()): Sheet[] {
  const note = noteOf(store, now)
  const expected = (o: Opportunity) => (o.stage === 'cotizacion' && o.amount ? expectedOf([o]) : null)
  const sellerOf = (o: Opportunity) => o.owner_name ?? NO_SELLER
  const open = <V,>(o: Opportunity, v: V) => (isClosed(o.stage) ? null : v)
  const all = tableSheet<Opportunity>('Oportunidades', [
    { header: 'Cliente', value: o => o.company?.trim() || o.name },
    { header: 'Avance', value: o => STAGE_INFO[o.stage].one, tones: STAGE_TONES },
    { header: 'Monto', kind: 'money', value: o => o.amount, total: 'sum' },
    { header: 'Esperado', kind: 'money', soft: true, value: expected, total: 'sum' },
    { header: 'Vendedor', value: sellerOf },
    { header: 'Días sin contacto', kind: 'int', value: o => open(o, o.days_idle) },
    { header: 'Próximo seguimiento', value: o => open(o, o.next_action_at ? o.next_action || 'Dar seguimiento' : 'Sin seguimiento') },
    { header: 'Fecha', kind: 'date', value: o => open(o, o.next_action_at) },
    { header: 'Cotización', kind: 'int', value: o => o.folio },
    { header: 'Cotizado el', kind: 'date', value: o => o.quoted_on },
    { header: 'Ganada o perdida el', kind: 'date', value: o => o.closed_on },
    { header: 'Contacto', value: o => (o.company?.trim() ? o.name : '') },
    { header: 'Teléfono', kind: 'code', value: o => sheetPhone(o.phone) },
    { header: 'Segmento', value: o => o.segment },
    { header: 'Zona', value: o => o.zone },
    { header: 'Nota', kind: 'note', value: o => o.note },
  ], list, { title: 'Oportunidades', note: note + filterHint(list), countLabel: 'Oportunidades', fixed: 1 })

  const summary = (name: string, header: 'Avance' | 'Vendedor', names: string[], of: (o: Opportunity) => string): Sheet => {
    const rows = names.map((n): Group => {
      const own = list.filter(o => of(o) === n)
      return { name: n, count: own.length, amount: cents(own.map(o => o.amount ?? 0)), expected: cents(own.map(o => expected(o) ?? 0)) }
    }).filter(g => g.count)
    if (header === 'Vendedor') rows.sort((a, b) => b.amount - a.amount)
    return tableSheet<Group>(name, [
      { header, value: g => g.name, ...(header === 'Avance' ? { tones: STAGE_TONES } : {}) },
      { header: 'Oportunidades', kind: 'int', value: g => g.count, total: 'sum', formula: at => countOf(all, header)(at.cell(header)) },
      { header: 'Monto', kind: 'money', value: g => g.amount, total: 'sum', formula: at => sumOf(all, header, 'Monto')(at.cell(header)) },
      { header: 'Esperado', kind: 'money', soft: true, value: g => g.expected, total: 'sum', formula: at => sumOf(all, header, 'Esperado')(at.cell(header)) },
    ], rows, { title: name, note: `${note} · Esperado: el monto por la probabilidad de que se venda`, totalLabel: 'Total', chart: { title: `Monto por ${header.toLowerCase()}`, value: 'Monto' } }).sheet
  }
  const sellers = [...new Set(list.map(sellerOf))]
  return [
    all.sheet,
    summary('Por avance', 'Avance', STAGES.map(s => STAGE_INFO[s].one), o => STAGE_INFO[o.stage].one),
    ...(sellers.length > 1 ? [summary('Por vendedor', 'Vendedor', sellers, sellerOf)] : []),
  ]
}

/* ── Cotizaciones ─────────────────────────────────────────────────────────── */

const QUOTE_TONES: Record<string, Tone> = Object.fromEntries(Object.values(STATUS_INFO).map(s => [s.label, s.tone]))
type QuoteLine = { quote: Row; item: QuoteItem }

/**
 * Las cotizaciones, cada producto cotizado y cuánto suma cada estado. `title`
 * en false: solo datos (la copia de toda la información), sin el resumen.
 */
export function quoteSheets(quotes: readonly Row[], today: string, opts: { store: ExportStore; report: boolean; filters?: string; now?: Date }): Sheet[] {
  const { store, report, now = new Date() } = opts
  const note = noteOf(store, now, opts.filters)
  const at = (iso: unknown) => timeInZone(iso as string | null, store.timezone)
  const statusOf = (q: Row) => STATUS_INFO[displayStatus(q.status as QuoteStatus, q.valid_until, today)]?.label ?? q.status
  const folio = (q: Row) => q.folio ?? 'Subida'
  const itemsOf = (q: Row) => ((q.items ?? []) as QuoteItem[]).filter(isFilled)
  const all = tableSheet<Row>('Cotizaciones', [
    { header: 'Folio', kind: 'int', value: folio },
    { header: 'Cliente', value: q => q.client_name },
    { header: 'Fecha', kind: 'date', value: q => q.issued_on },
    { header: 'Estado', value: statusOf, tones: QUOTE_TONES },
    { header: 'Subtotal', kind: 'money', value: q => num(q.subtotal), total: 'sum' },
    { header: 'Descuento', kind: 'money', value: q => num(q.discount), total: 'sum' },
    { header: 'IVA', kind: 'money', value: q => num(q.tax), total: 'sum' },
    { header: 'Total', kind: 'money', value: q => num(q.total), total: 'sum' },
    { header: 'Válida hasta', kind: 'date', value: q => q.valid_until },
    { header: 'Enviada', kind: 'datetime', value: q => at(q.sent_at) },
    { header: 'Vista por el cliente', kind: 'datetime', value: q => at(q.viewed_at) },
    { header: 'Hizo', value: q => q.user_name },
    { header: 'Teléfono', kind: 'code', value: q => sheetPhone(q.client_phone) },
    { header: 'Correo', value: q => q.client_email },
    // En un renglón: suelen ser las mismas en todas y harían altísima la lista
    { header: 'Condiciones', soft: true, value: q => q.notes },
    {
      header: 'Productos', kind: 'note',
      value: q => (q.file_name ? `Archivo subido: ${q.file_name}` : itemsOf(q).map(i => [fmtQty(i.quantity), i.unit, i.description, `a ${fmtMoney(i.price)}`].filter(Boolean).join(' ')).join('\n')),
    },
  ], quotes, { ...(report ? { title: 'Cotizaciones', note: note + filterHint(quotes) } : {}), countLabel: 'Cotizaciones', fixed: 2, empty: 'Ninguna cotización coincide.' })

  const lines = quotes.flatMap((quote): QuoteLine[] => (quote.file_name ? [] : itemsOf(quote).map(item => ({ quote, item }))))
  const products = tableSheet<QuoteLine>('Productos cotizados', [
    { header: 'Producto', value: l => l.item.description },
    { header: 'Cantidad', kind: 'number', value: l => l.item.quantity, total: 'sum' },
    { header: 'Unidad', value: l => l.item.unit },
    { header: 'Precio sin IVA', kind: 'money', value: l => l.item.price },
    {
      header: 'Importe sin IVA', kind: 'money', value: l => lineTotal(l.item), total: 'sum',
      formula: x => `ROUND(${x.cell('Cantidad')}*${x.cell('Precio sin IVA')},2)`,
    },
    { header: 'Folio', kind: 'int', value: l => folio(l.quote) },
    { header: 'Cliente', value: l => l.quote.client_name },
    { header: 'Fecha', kind: 'date', value: l => l.quote.issued_on },
    { header: 'Estado', value: l => statusOf(l.quote), tones: QUOTE_TONES },
    { header: 'Hizo', value: l => l.quote.user_name },
  ], lines, { ...(report ? { title: 'Productos cotizados', note: `${note} · Un renglón por producto; los descuentos van en la hoja Cotizaciones` } : {}), countLabel: 'Renglones', fixed: 1, empty: 'Sin productos: son archivos subidos o cotizaciones vacías.' })
  if (!report) return [all.sheet, products.sheet]

  const rows = QUOTE_VIEWS.flatMap(v => {
    if (!v.key) return []
    const name = STATUS_INFO[v.key].label
    const own = quotes.filter(q => statusOf(q) === name)
    return own.length ? [{ name, count: own.length, total: cents(own.map(q => num(q.total) ?? 0)) }] : []
  })
  const byStatus = tableSheet<typeof rows[number]>('Por estado', [
    { header: 'Estado', value: r => r.name, tones: QUOTE_TONES },
    { header: 'Cotizaciones', kind: 'int', value: r => r.count, total: 'sum', formula: x => countOf(all, 'Estado')(x.cell('Estado')) },
    { header: 'Total', kind: 'money', value: r => r.total, total: 'sum', formula: x => sumOf(all, 'Estado', 'Total')(x.cell('Estado')) },
  ], rows, { title: 'Por estado', note, totalLabel: 'Total', empty: 'Ninguna cotización coincide.', chart: { title: 'Total por estado', value: 'Total' } })
  return [all.sheet, byStatus.sheet, products.sheet]
}

/** «Enviadas · Este mes · De Ana · Busca «hotel»»: los filtros de la pantalla, en palabras. */
export function quoteFilters(query: string, quotes: readonly Row[]): string {
  const sp = new URLSearchParams(query)
  const status = sp.get('status') as QuoteDisplayStatus | null, period = sp.get('period'), q = sp.get('q')
  return [
    status && QUOTE_VIEWS.find(v => v.key === status)?.label,
    period && QUOTE_PERIOD_OPTIONS.find(p => p.value === period)?.label,
    sp.get('user') && quotes[0]?.user_name && `De ${quotes[0].user_name}`,
    q && `Busca «${q}»`,
  ].filter(Boolean).join(' · ')
}

/* ── Campañas ─────────────────────────────────────────────────────────────── */

const DELIVERY: Record<CampaignBucket, string> = { read: 'Leído', delivered: 'Entregado', pending: 'Sin confirmar', failed: 'No llegó' }
const DELIVERY_TONES: Record<string, Tone> = { 'Respondió': 'ok', 'Leído': 'info', 'Entregado': 'muted', 'Sin confirmar': 'warn', 'No llegó': 'danger' }
const ratio = (part: number, all: number) => (all ? part / all : '')

/** Los mismos números que Resultados: enviadas son las que no fallaron; leídas incluye a quien contestó. */
function campaignCounts(c: CampaignDetail) {
  const n = (is: (r: CampaignRecipient) => boolean) => c.recipients.filter(is).length
  const failed = n(r => r.bucket === 'failed')
  const replied = n(r => r.bucket !== 'failed' && r.replied)
  return { total: c.recipients.length, failed, sent: c.recipients.length - failed, seen: replied + n(r => r.bucket === 'read' && !r.replied), replied, pending: n(r => r.bucket === 'pending') }
}

/** Una o varias campañas: sus números, cada persona y por qué no les llegó a los demás. */
export function campaignSheets(list: readonly CampaignDetail[], store: ExportStore, now = new Date()): Sheet[] {
  const one = list.length === 1 ? list[0] : null
  const at = (iso: string) => timeInZone(iso, store.timezone)
  const note = noteOf(store, now, one?.label, one && `Enviada el ${longDay(at(one.startedAt))}`)
  const rows = list.map(c => ({ c, n: campaignCounts(c) }))
  const sum = one ? undefined : 'sum' as const
  const rate = (header: string, of: 'seen' | 'replied', from: string): Column<typeof rows[number]> => {
    const [part, sent] = [rows.reduce((s, r) => s + r.n[of], 0), rows.reduce((s, r) => s + r.n.sent, 0)]
    return { header, kind: 'percent', bar: true, value: r => ratio(r.n[of], r.n.sent), ...(one ? {} : { total: { value: ratio(part, sent) } }), formula: x => `IF(${x.cell('Enviadas')}=0,"",${x.cell(from)}/${x.cell('Enviadas')})` }
  }
  const summary = tableSheet<typeof rows[number]>('Resumen', [
    { header: 'Campaña', value: r => templateTitle(r.c.template) },
    { header: 'A quién', value: r => r.c.label },
    { header: 'Fecha', kind: 'datetime', value: r => at(r.c.startedAt) },
    { header: 'Destinatarios', kind: 'int', value: r => r.n.total, total: sum },
    { header: 'Enviadas', kind: 'int', value: r => r.n.sent, total: sum },
    { header: 'Leídas', kind: 'int', value: r => r.n.seen, total: sum },
    { header: 'Respondieron', kind: 'int', value: r => r.n.replied, total: sum },
    rate('% leídas', 'seen', 'Leídas'),
    rate('% respondieron', 'replied', 'Respondieron'),
    { header: 'No llegaron', kind: 'int', value: r => r.n.failed, total: sum },
    { header: 'Sin confirmar', kind: 'int', soft: true, value: r => r.n.pending, total: sum },
  ], rows, { title: one ? templateTitle(one.template) : 'Campañas', note, totalLabel: 'Total', fixed: 1 })

  if (one) {
    // De cuántos se mandó a cuántos contestaron: las cuatro cifras de su renglón
    const n = rows[0].n
    const values = [n.total, n.sent, n.seen, n.replied], names = ['Destinatarios', 'Enviadas', 'Leídas', 'Respondieron']
    summary.sheet.charts = [{
      kind: 'bars', title: 'De los destinatarios a las respuestas', alt: names.map((x, i) => `${x}: ${values[i]}`).join('; '),
      at: { row: 8, col: 1, width: 560, height: barsHeight(4) }, format: FORMATS.int,
      cats: { ref: "'Resumen'!$D$5:$G$5", values: names }, series: [{ name: 'Personas', data: { ref: "'Resumen'!$D$6:$G$6", values } }],
    }]
  }

  type Person = { c: CampaignDetail; r: CampaignRecipient }
  const everyone = list.flatMap(c => c.recipients.map((r): Person => ({ c, r })))
  const people = tableSheet<Person>('Destinatarios', [
    { header: 'Nombre', value: p => p.r.name || 'Sin nombre' },
    { header: 'Teléfono', kind: 'code', value: p => sheetPhone(p.r.phone) },
    { header: 'Segmento', value: p => p.r.segment },
    ...(one ? [] : [
      { header: 'Campaña', value: p => templateTitle(p.c.template) },
      { header: 'A quién', value: p => p.c.label },
    ] satisfies Column<Person>[]),
    { header: 'Estado', value: p => (p.r.replied && p.r.bucket !== 'failed' ? 'Respondió' : DELIVERY[p.r.bucket]), tones: DELIVERY_TONES },
    { header: 'Qué respondió', kind: 'note', value: p => p.r.reply },
    { header: 'Por qué no llegó', value: p => (p.r.bucket === 'failed' ? failReason(p.r) : '') },
    { header: 'Enviado', kind: 'datetime', value: p => at(p.r.sentAt) },
    { header: 'Última actualización', kind: 'datetime', soft: true, value: p => at(p.r.updatedAt) },
  ], everyone, { title: 'Destinatarios', note, fixed: 1, empty: 'Sin destinatarios.' })

  const reasons = new Map<string, { reason: string; kind: FailureKind; count: number }>()
  for (const { r } of everyone) {
    if (r.bucket !== 'failed') continue
    const reason = failReason(r)
    const hit = reasons.get(reason)
    if (hit) hit.count++
    else reasons.set(reason, { reason, kind: r.kind ?? 'other', count: 1 })
  }
  const why = [...reasons.values()].sort((a, b) => b.count - a.count)
  return [summary.sheet, people.sheet, ...(why.length ? [tableSheet<typeof why[number]>('Por qué no llegaron', [
    { header: 'Motivo', value: w => w.reason },
    { header: 'Personas', kind: 'int', bar: true, value: w => w.count, total: 'sum', formula: x => countOf(people, 'Por qué no llegó')(x.cell('Motivo')) },
    { header: 'Qué hacer', kind: 'note', value: w => FAILURE_KINDS[w.kind].hint || 'Revisa que el número esté bien escrito o llámale.' },
  ], why, { title: 'Por qué no llegaron', note, totalLabel: 'Total' }).sheet] : [])]
}

/* ── Toda la información de la tienda ─────────────────────────────────────── */

const REMINDER_LABELS: Record<string, string> = { task: 'Tarea', call: 'Llamada', email: 'Correo', whatsapp: 'WhatsApp', meeting: 'Reunión' }
export type StoreParts = { contacts: Row[]; activities: Row[]; reminders: Row[]; quotes: Row[]; products: Product[]; lists: PriceList[]; catalogs: Row[] }

/** La copia completa: una portada con lo que trae y cada cosa en su hoja, lista para usarse en otro lado. */
export function storeSheets(p: StoreParts, today: string, store: ExportStore, now = new Date()): Sheet[] {
  const at = (iso: unknown) => timeInZone(iso as string | null, store.timezone)
  const contactName = new Map(p.contacts.map(c => [c.id, c.company?.trim() || c.name]))
  const contacts = contactsSheet(p.contacts, { profile: 'backup', timezone: store.timezone })
  const activities = tableSheet<Row>('Historial comercial', [
    { header: 'Fecha', kind: 'datetime', value: a => at(a.created_at) },
    // Contacto borrado: el nombre que tenía (sus ventas y llamadas siguen contando)
    { header: 'Cliente', value: a => (a.contact_id && contactName.get(a.contact_id)) || (a.contact_name ? `${a.contact_name} (borrado)` : '') },
    { header: 'Tipo', value: a => KIND_LABELS[a.kind as ActivityKind] ?? a.kind },
    { header: 'Resultado', value: a => resultLabel(a.result) },
    { header: 'Nota', kind: 'note', value: a => a.note },
    { header: 'Monto cotizado', kind: 'money', value: a => num(a.quote_amount) },
    { header: 'Monto vendido', kind: 'money', value: a => num(a.sale_amount) },
    { header: 'Próxima acción', value: a => a.next_action },
    { header: 'Fecha próxima', kind: 'date', value: a => a.next_action_at },
    { header: 'Registró', value: a => a.user_name },
  ], p.activities).sheet
  const reminders = tableSheet<Row>('Agenda', [
    { header: 'Fecha y hora', kind: 'datetime', value: r => String(r.reminder_date ?? '').slice(0, 16) },   // hora de la tienda, sin zona
    { header: 'Cliente', value: r => r.lead_name },
    { header: 'Nota', kind: 'note', value: r => r.nota },
    { header: 'Tipo', value: r => REMINDER_LABELS[r.type] ?? r.type },
    { header: 'Hecho', value: r => (r.completado ? 'Sí' : 'No'), tones: { 'Sí': 'ok' } },
    { header: 'Hecho el', kind: 'datetime', value: r => at(r.completado_at) },
    { header: 'Responsable', value: r => r.user_name },
  ], p.reminders).sheet
  const [quotes, quoteLines] = quoteSheets(p.quotes, today, { store, report: false, now })
  const products = productsSheet(p.products, p.lists, { withCost: true })
  const catalogs = tableSheet<Row>('Catálogos', [
    { header: 'Tipo', value: c => (c.type === 'segment' ? 'Segmento' : 'Canal') },
    { header: 'Valor', value: c => c.label },
  ], p.catalogs).sheet

  const parts: [Sheet, string][] = [
    [contacts, 'Tus contactos con sus datos, su avance, su responsable y su siguiente paso'],
    [activities, 'Cada llamada, WhatsApp, visita, correo y venta que se registró'],
    [reminders, 'Tus recordatorios, los pendientes y los que ya se hicieron'],
    [quotes, 'Cada cotización con su estado y sus montos'],
    [quoteLines, 'Lo que se cotizó, un renglón por producto'],
    [products, 'Tu catálogo con existencias, costo y el precio de cada lista'],
    [catalogs, 'Tus segmentos y canales'],
  ]
  const widths = [2, 26, 13, ...wide(78)]
  const header: Style = { bold: true, size: 9, color: 'FFFFFF', fill: INK, v: 'center' }
  const line: Style = { v: 'center', bottom: { color: LINE } }
  const first = 6
  const cover: Sheet = {
    name: 'Resumen', widths, gridLines: false, tabColor: 'E50A26', print: { onePage: true },
    links: parts.map(([sh], i) => ({ ref: `B${first + i}`, sheet: sh.name })),
    rows: [
      spectrumRow(widths),
      { h: 32, cells: [undefined, { v: 'Toda tu información', s: { ...TITLE, size: 18 } }] },
      { h: 18, cells: [undefined, { v: noteOf(store, now), s: SUBTITLE }] },
      { h: 8, cells: [] },
      { h: 24, cells: [undefined, { v: 'Hoja', s: { ...header, h: 'left', indent: 1 } }, { v: 'Registros', s: { ...header, h: 'right' } }, ...across('Qué trae', { ...header, h: 'left', indent: 2 })] },
      ...parts.map(([sh, what]): Sheet['rows'][number] => ({ h: 24, cells: [
        undefined,
        { v: sh.name, s: { ...line, h: 'left', indent: 1, bold: true, underline: true, color: '24389F' } },
        { v: sh.table?.count ?? 0, s: { ...line, h: 'right', format: FORMATS.int } },
        ...across(what, { ...line, h: 'left', color: MUTED, indent: 2 }),
      ] })),
      { h: 28, cells: [undefined, { v: 'Este mismo archivo se puede volver a subir en Contactos → Importar y en Productos → Importar.', s: SUBTITLE }] },
    ],
  }
  return [cover, contacts, activities, reminders, quotes, quoteLines, products, catalogs]
}
