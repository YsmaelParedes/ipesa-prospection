/**
 * Escribe un Excel (.xlsx) con formato: estilos, tablas con filtros, renglones
 * fijos, reglas de color, listas para elegir, gráficas y cómo se imprime. Es el
 * motor de todas las descargas; qué lleva cada archivo está en lib/exportSheets
 * y cómo se ve, en lib/exportTables.
 *
 * ¿Por qué no `xlsx` (SheetJS)? Su versión libre lee muy bien (la usa
 * lib/sheetFile para importar) pero no escribe colores, anchos por estilo ni
 * gráficas. Puro: navegador y pruebas (tests/workbook.test.cjs).
 *
 * Cada archivo cumple el estándar de Office (ECMA-376): el orden de los
 * elementos importa; si agregas uno, va donde lo pide el esquema o Excel
 * ofrecerá «reparar» el archivo.
 */
import { strToU8, zipSync, type Zippable } from 'fflate'
import { chartXml, type Chart } from './workbookCharts'
import { FONT, clean, esc } from './workbookXml'

/** Colores en RRGGBB, sin «#». */
type Edge = { color: string; weight?: 'thin' | 'medium' }
export type Style = {
  bold?: boolean; size?: number; color?: string; underline?: boolean
  /** Un color, o de uno a otro de izquierda a derecha. */
  fill?: string | { from: string; to: string }
  top?: Edge; bottom?: Edge; left?: Edge; right?: Edge
  /** Formato de número de Excel. */
  format?: string
  h?: 'left' | 'center' | 'right'; v?: 'top' | 'center' | 'bottom'
  wrap?: boolean; indent?: number
}
/** `f`: fórmula sin «=»; `v` es su resultado, para que se vea aunque el visor no calcule. */
export type Cell = { v?: string | number | null; f?: string; s?: Style }
export type Rule =
  | { ref: string; kind: 'bar'; color: string; /** Lo que mide la barra llena (si no, el más alto). */ max?: number }
  | { ref: string; kind: 'equals'; value: string; color: string; fill: string }
  | { ref: string; kind: 'above' | 'below'; than: number; color: string }
export type Sheet = {
  name: string
  /** Ancho de cada columna, en caracteres. */
  widths: number[]
  /** `h`: alto en puntos. */
  rows: { h?: number; cells: (Cell | undefined)[] }[]
  freeze?: { rows: number; cols: number }
  /** Tabla de Excel (filtros y franjas): su primer renglón es el de los encabezados. */
  table?: { row: number; headers: string[]; count: number }
  rules?: Rule[]
  choices?: { ref: string; options?: string[]; strict?: string; title: string; text: string }[]
  /** Celdas que llevan a otra hoja del archivo. */
  links?: { ref: string; sheet: string }[]
  /** Números guardados como texto a propósito (teléfonos, SKU): sin el triángulo verde. */
  textNumbers?: string[]
  charts?: Chart[]
  gridLines?: boolean
  tabColor?: string
  print?: { portrait?: boolean; onePage?: boolean; /** Se repite en cada hoja impresa. */ headerRow?: number }
}
export type Workbook = { title: string; author: string; created?: Date; /** Pie de cada hoja impresa. */ footer?: string; sheets: Sheet[] }

const BASE_SIZE = 10
const BASE_COLOR = '131313'
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** 1 → A, 27 → AA. */
export function colName(n: number): string {
  let s = ''
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}
/** Una hoja dentro de una fórmula: 'Por día'. */
export const sheetRef = (name: string) => `'${name.replace(/'/g, "''")}'`

/** Lo más que cabe en una celda. */
const CELL_MAX = 32_767
/** Excel lee «_x0041_» como una letra: se escapa para que un texto así salga tal cual. */
const cellText = (s: string) => esc(clean(s).slice(0, CELL_MAX).replace(/_x([0-9A-Fa-f]{4})_/g, '_x005F_x$1_'))

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PKG = 'http://schemas.openxmlformats.org/package/2006'
/** Estilo de tabla del archivo: franjas que siguen parejas al ordenar o filtrar. */
const TABLE_STYLE = 'Matices'
const STRIPE = 'F7F7F8'

/** Una lista sin repetidos: da a cada valor su número. */
class Pool {
  readonly items: string[] = []
  private readonly at = new Map<string, number>()
  constructor(...first: string[]) { first.forEach(x => this.add(x)) }
  add(xml: string): number {
    const hit = this.at.get(xml)
    if (hit !== undefined) return hit
    this.at.set(xml, this.items.length)
    return this.items.push(xml) - 1
  }
}

class Styles {
  private readonly fonts = new Pool(Styles.font({}))
  private readonly fills = new Pool('<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>')
  private readonly borders = new Pool('<border><left/><right/><top/><bottom/><diagonal/></border>')
  private readonly formats = new Pool()
  private readonly xfs = new Pool('<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>')
  private readonly dxfs = new Pool(`<dxf><fill><patternFill patternType="solid"><fgColor rgb="FF${STRIPE}"/><bgColor rgb="FF${STRIPE}"/></patternFill></fill></dxf>`)
  /** Un mismo objeto de estilo se resuelve una vez (hay miles de celdas por estilo). */
  private readonly known = new Map<Style, number>()

  private static font({ bold, underline, size = BASE_SIZE, color = BASE_COLOR }: Style) {
    return `<font>${bold ? '<b/>' : ''}${underline ? '<u/>' : ''}<sz val="${size}"/><color rgb="FF${color}"/><name val="${FONT}"/><family val="2"/></font>`
  }
  private static fill(fill: NonNullable<Style['fill']>) {
    return typeof fill === 'string'
      ? `<fill><patternFill patternType="solid"><fgColor rgb="FF${fill}"/><bgColor indexed="64"/></patternFill></fill>`
      : `<fill><gradientFill><stop position="0"><color rgb="FF${fill.from}"/></stop><stop position="1"><color rgb="FF${fill.to}"/></stop></gradientFill></fill>`
  }
  id(s: Style | undefined): number {
    if (!s) return 0
    const hit = this.known.get(s)
    if (hit !== undefined) return hit
    const edge = (name: string, e?: Edge) => (e ? `<${name} style="${e.weight ?? 'thin'}"><color rgb="FF${e.color}"/></${name}>` : `<${name}/>`)
    const font = this.fonts.add(Styles.font(s))
    const fill = s.fill ? this.fills.add(Styles.fill(s.fill)) : 0
    const border = this.borders.add(`<border>${edge('left', s.left)}${edge('right', s.right)}${edge('top', s.top)}${edge('bottom', s.bottom)}<diagonal/></border>`)
    // «@» (texto) es el 49 de Excel; los propios empiezan en 164
    const format = !s.format ? 0 : s.format === '@' ? 49 : 164 + this.formats.add(s.format)
    const align = [
      s.h && `horizontal="${s.h}"`, s.v && `vertical="${s.v}"`, s.wrap && 'wrapText="1"', s.indent && `indent="${s.indent}"`,
    ].filter(Boolean).join(' ')
    const xf = `<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${
      align ? ` applyAlignment="1"><alignment ${align}/></xf>` : '/>'}`
    const id = this.xfs.add(xf)
    this.known.set(s, id)
    return id
  }
  rule(color: string, fill?: string): number {
    return this.dxfs.add(`<dxf><font><color rgb="FF${color}"/></font>${fill ? `<fill><patternFill><bgColor rgb="FF${fill}"/></patternFill></fill>` : ''}</dxf>`)
  }
  xml(): string {
    const list = (tag: string, items: string[]) => `<${tag} count="${items.length}">${items.join('')}</${tag}>`
    const formats = this.formats.items.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`)
    return `${HEAD}<styleSheet xmlns="${MAIN}">${formats.length ? list('numFmts', formats) : ''}${list('fonts', this.fonts.items)}${list('fills', this.fills.items)}${
      list('borders', this.borders.items)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${list('cellXfs', this.xfs.items)}${
      ''}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>${list('dxfs', this.dxfs.items)}${
      ''}<tableStyles count="1" defaultTableStyle="${TABLE_STYLE}" defaultPivotStyle="PivotStyleLight16"><tableStyle name="${TABLE_STYLE}" pivot="0" count="1"><tableStyleElement type="secondRowStripe" dxfId="0"/></tableStyle></tableStyles></styleSheet>`
  }
}

function cellXml(ref: string, c: Cell, styles: Styles, texts: Pool): string {
  const s = styles.id(c.s)
  const open = `<c r="${ref}"${s ? ` s="${s}"` : ''}`
  const f = c.f ? `<f>${esc(c.f)}</f>` : ''
  if (typeof c.v === 'number' && Number.isFinite(c.v)) return `${open}>${f}<v>${c.v}</v></c>`
  if (typeof c.v === 'string' && (c.v !== '' || f)) {
    return f ? `${open} t="str">${f}<v>${cellText(c.v)}</v></c>` : `${open} t="s"><v>${texts.add(cellText(c.v))}</v></c>`
  }
  return f ? `${open}>${f}</c>` : s ? `${open}/>` : ''
}

/**
 * Una barra se escribe dos veces: la regla de Excel 2007 (degradada, y nunca
 * vacía) y su extensión de 2010 (sólida, de 0 a 100 %), unidas por su id.
 */
const X14 = 'xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main"'
const barId = (sheet: number, priority: number) => `{6D617469-6365-4000-8000-${String(sheet).padStart(4, '0')}${String(priority).padStart(8, '0')}}`
function barsExt(rules: Rule[], sheet: number): string {
  const list = rules.flatMap((r, i) => (r.kind === 'bar'
    ? [`<x14:conditionalFormatting xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main"><x14:cfRule type="dataBar" id="${barId(sheet, i + 1)}"><x14:dataBar minLength="0" maxLength="100" gradient="0"><x14:cfvo type="num"><xm:f>0</xm:f></x14:cfvo>${
      r.max === undefined ? '<x14:cfvo type="autoMax"/>' : `<x14:cfvo type="num"><xm:f>${r.max}</xm:f></x14:cfvo>`}<x14:negativeFillColor rgb="FF${r.color}"/><x14:axisColor rgb="FF000000"/></x14:dataBar></x14:cfRule><xm:sqref>${r.ref}</xm:sqref></x14:conditionalFormatting>`] : []))
  return list.length ? `<extLst><ext ${X14} uri="{78C0D931-6437-407d-A8EE-F0AAD7539E65}"><x14:conditionalFormattings>${list.join('')}</x14:conditionalFormattings></ext></extLst>` : ''
}

function ruleXml(r: Rule, priority: number, styles: Styles, sheet: number): string {
  const rule = r.kind === 'bar'
    ? `<cfRule type="dataBar" priority="${priority}"><dataBar><cfvo type="num" val="0"/><cfvo type="${r.max === undefined ? 'max' : 'num'}"${r.max === undefined ? '' : ` val="${r.max}"`}/><color rgb="FF${r.color}"/></dataBar><extLst><ext ${X14} uri="{B025F937-C7B1-47D3-B67F-A62EFF666E3E}"><x14:id>${barId(sheet, priority)}</x14:id></ext></extLst></cfRule>`
    : r.kind === 'equals'
      ? `<cfRule type="cellIs" dxfId="${styles.rule(r.color, r.fill)}" priority="${priority}" operator="equal"><formula>"${esc(r.value.replace(/"/g, '""'))}"</formula></cfRule>`
      // Un texto cuenta como «mayor que cero» en Excel: solo los números se pintan
      : `<cfRule type="expression" dxfId="${styles.rule(r.color)}" priority="${priority}"><formula>AND(ISNUMBER(${r.ref.split(':')[0]}),${r.ref.split(':')[0]}${r.kind === 'above' ? '&gt;' : '&lt;'}${r.than})</formula></cfRule>`
  return `<conditionalFormatting sqref="${r.ref}">${rule}</conditionalFormatting>`
}

function sheetXml(sh: Sheet, index: number, styles: Styles, texts: Pool, footer: string | undefined, hasTable: boolean): string {
  const width = Math.max(1, sh.widths.length, ...sh.rows.map(r => r.cells.length))
  const rows = sh.rows.map((r, i) => {
    const cells = r.cells.map((c, j) => (c ? cellXml(`${colName(j + 1)}${i + 1}`, c, styles, texts) : '')).join('')
    return cells || r.h ? `<row r="${i + 1}"${r.h ? ` ht="${r.h}" customHeight="1"` : ''}>${cells}</row>` : ''
  }).join('')
  const { rows: fr = 0, cols: fc = 0 } = sh.freeze ?? {}
  const corner = `${colName(fc + 1)}${fr + 1}`
  const pane = fr && fc ? 'bottomRight' : fr ? 'bottomLeft' : 'topRight'
  const view = `<sheetView${sh.gridLines === false ? ' showGridLines="0"' : ''}${index === 0 ? ' tabSelected="1"' : ''} workbookViewId="0">${
    fr || fc ? `<pane${fc ? ` xSplit="${fc}"` : ''}${fr ? ` ySplit="${fr}"` : ''} topLeftCell="${corner}" activePane="${pane}" state="frozen"/><selection pane="${pane}" activeCell="${corner}" sqref="${corner}"/>` : ''}</sheetView>`
  const print = sh.print ?? {}
  const choices = sh.choices ?? []
  const validations = choices.map(c =>
    `<dataValidation${c.options ? ' type="list"' : ''} allowBlank="1" showInputMessage="1"${c.strict ? ` showErrorMessage="1" errorTitle="${esc(c.title)}" error="${esc(c.strict)}"` : ''} promptTitle="${esc(c.title.slice(0, 32))}" prompt="${esc(c.text.slice(0, 255))}" sqref="${c.ref}">${
      c.options ? `<formula1>"${esc(c.options.join(','))}"</formula1>` : ''}</dataValidation>`).join('')
  return `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr>${sh.tabColor ? `<tabColor rgb="FF${sh.tabColor}"/>` : ''}<pageSetUpPr fitToPage="1"/></sheetPr>${
    ''}<dimension ref="A1:${colName(width)}${Math.max(1, sh.rows.length)}"/><sheetViews>${view}</sheetViews><sheetFormatPr defaultRowHeight="15"/>${
    sh.widths.length ? `<cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${rows}</sheetData>${
    (sh.rules ?? []).map((r, i) => ruleXml(r, i + 1, styles, index + 1)).join('')}${
    validations ? `<dataValidations count="${choices.length}">${validations}</dataValidations>` : ''}${
    sh.links?.length ? `<hyperlinks>${sh.links.map(l => `<hyperlink ref="${l.ref}" location="${esc(sheetRef(l.sheet))}!A1" display="${esc(l.sheet)}"/>`).join('')}</hyperlinks>` : ''}${
    ''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="1" orientation="${print.portrait ? 'portrait' : 'landscape'}" fitToWidth="1" fitToHeight="${print.onePage ? 1 : 0}"/>${
    // «&» inicia un código en el pie de página: el de un nombre se escribe doble
    ''}<headerFooter><oddFooter>${esc(`&L&8${(footer ?? '').replace(/&/g, '&&')}&R&8Página &P de &N`)}</oddFooter></headerFooter>${
    sh.textNumbers?.length ? `<ignoredErrors>${sh.textNumbers.map(ref => `<ignoredError sqref="${ref}" numberStoredAsText="1"/>`).join('')}</ignoredErrors>` : ''}${
    sh.charts?.length ? '<drawing r:id="rId1"/>' : ''}${hasTable ? `<tableParts count="1"><tablePart r:id="rId${sh.charts?.length ? 2 : 1}"/></tableParts>` : ''}${barsExt(sh.rules ?? [], index + 1)}</worksheet>`
}

/** Excel pide encabezados distintos (sin contar mayúsculas) y con texto; si no, va sin tabla. */
const canBeTable = (t: NonNullable<Sheet['table']>) =>
  t.count > 0 && t.headers.every(h => h.trim() && !/[\n\t]/.test(h)) && new Set(t.headers.map(h => h.toLowerCase())).size === t.headers.length

/** «Por día» → Por_dia: el nombre de su tabla en Excel. */
const tableName = (sheet: string) => {
  const plain = sheet.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  return /^[A-Za-z]/.test(plain) ? plain : `T_${plain}`
}
function tableXml(id: number, sheet: Sheet): string {
  const t = sheet.table!
  const ref = `A${t.row}:${colName(t.headers.length)}${t.row + t.count}`
  const name = tableName(sheet.name)
  return `${HEAD}<table xmlns="${MAIN}" id="${id}" name="${name}" displayName="${name}" ref="${ref}" totalsRowShown="0"><autoFilter ref="${ref}"/><tableColumns count="${t.headers.length}">${
    t.headers.map((h, i) => `<tableColumn id="${i + 1}" name="${cellText(h)}"/>`).join('')}</tableColumns><tableStyleInfo name="${TABLE_STYLE}" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`
}

/** Píxeles → EMU, la medida de los dibujos de Office. */
const EMU = 9525
const spot = (col: number, dx: number, row: number) => `<xdr:col>${col - 1}</xdr:col><xdr:colOff>${dx * EMU}</xdr:colOff><xdr:row>${row - 1}</xdr:row><xdr:rowOff>0</xdr:rowOff>`
const drawingXml = (charts: Chart[]) => `${HEAD}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${
  charts.map((c, i) => `${c.at.to ? '<xdr:twoCellAnchor editAs="oneCell">' : '<xdr:oneCellAnchor>'}<xdr:from>${spot(c.at.col, c.at.dx ?? 0, c.at.row)}</xdr:from>${
    c.at.to ? `<xdr:to>${spot(c.at.to.col, 0, c.at.to.row)}</xdr:to>` : `<xdr:ext cx="${Math.round(c.at.width) * EMU}" cy="${Math.round(c.at.height) * EMU}"/>`}<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Gráfica ${i + 1}" descr="${esc(c.alt)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>${
    ''}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="${REL}" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:${c.at.to ? 'twoCellAnchor' : 'oneCellAnchor'}>`).join('')}</xdr:wsDr>`

const relsXml = (list: { type: string; target: string }[]) =>
  `${HEAD}<Relationships xmlns="${PKG}/relationships">${list.map((r, i) => `<Relationship Id="rId${i + 1}" Type="${r.type.startsWith('http') ? r.type : `${REL}/${r.type}`}" Target="${r.target}"/>`).join('')}</Relationships>`

/** El archivo, listo para guardarse. */
export function workbookBytes(book: Workbook): Uint8Array<ArrayBuffer> {
  const styles = new Styles()
  const texts = new Pool()
  const files: Record<string, string> = {}
  const types: string[] = []
  const part = (path: string, type: string, xml: string) => {
    files[path] = xml
    types.push(`<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-${type}+xml"/>`)
  }
  let tables = 0, charts = 0, drawings = 0

  book.sheets.forEach((sh, i) => {
    const hasTable = !!sh.table && canBeTable(sh.table)
    part(`xl/worksheets/sheet${i + 1}.xml`, 'officedocument.spreadsheetml.worksheet', sheetXml(sh, i, styles, texts, book.footer, hasTable))
    const rels: { type: string; target: string }[] = []
    if (sh.charts?.length) {
      const id = ++drawings
      rels.push({ type: 'drawing', target: `../drawings/drawing${id}.xml` })
      part(`xl/drawings/drawing${id}.xml`, 'officedocument.drawing', drawingXml(sh.charts))
      files[`xl/drawings/_rels/drawing${id}.xml.rels`] = relsXml(sh.charts.map(c => {
        const n = ++charts
        part(`xl/charts/chart${n}.xml`, 'officedocument.drawingml.chart', chartXml(c))
        return { type: 'chart', target: `../charts/chart${n}.xml` }
      }))
    }
    if (hasTable) {
      const id = ++tables
      rels.push({ type: 'table', target: `../tables/table${id}.xml` })
      part(`xl/tables/table${id}.xml`, 'officedocument.spreadsheetml.table', tableXml(id, sh))
    }
    if (rels.length) files[`xl/worksheets/_rels/sheet${i + 1}.xml.rels`] = relsXml(rels)
  })

  const titles = book.sheets.flatMap((sh, i) => (sh.print?.headerRow
    ? [`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${esc(sheetRef(sh.name))}!$${sh.print.headerRow}:$${sh.print.headerRow}</definedName>`] : []))
  part('xl/workbook.xml', 'officedocument.spreadsheetml.sheet.main',
    `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="15000" tabRatio="800"/></bookViews><sheets>${
      book.sheets.map((sh, i) => `<sheet name="${esc(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${titles.length ? `<definedNames>${titles.join('')}</definedNames>` : ''}<calcPr calcId="191029"/></workbook>`)
  files['xl/_rels/workbook.xml.rels'] = relsXml([
    ...book.sheets.map((_, i) => ({ type: 'worksheet', target: `worksheets/sheet${i + 1}.xml` })),
    { type: 'styles', target: 'styles.xml' }, { type: 'sharedStrings', target: 'sharedStrings.xml' },
  ])
  part('xl/styles.xml', 'officedocument.spreadsheetml.styles', styles.xml())
  part('xl/sharedStrings.xml', 'officedocument.spreadsheetml.sharedStrings',
    `${HEAD}<sst xmlns="${MAIN}" uniqueCount="${texts.items.length}">${texts.items.map(t => `<si><t xml:space="preserve">${t}</t></si>`).join('')}</sst>`)
  part('docProps/app.xml', 'officedocument.extended-properties',
    `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application></Properties>`)
  files['docProps/core.xml'] = `${HEAD}<cp:coreProperties xmlns:cp="${PKG}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(book.title)}</dc:title><dc:creator>${esc(book.author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${(book.created ?? new Date()).toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`
  types.push('<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>')
  files['_rels/.rels'] = relsXml([
    { type: 'officeDocument', target: 'xl/workbook.xml' },
    { type: `${PKG}/relationships/metadata/core-properties`, target: 'docProps/core.xml' },
    { type: 'extended-properties', target: 'docProps/app.xml' },
  ])

  const zip: Zippable = {
    // El índice del archivo va primero
    '[Content_Types].xml': strToU8(`${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${types.join('')}</Types>`),
  }
  for (const [path, xml] of Object.entries(files)) zip[path] = strToU8(xml)
  return zipSync(zip, { level: 6 }) as Uint8Array<ArrayBuffer>
}
