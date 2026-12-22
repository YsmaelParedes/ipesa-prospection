/**
 * Gráficas de Excel (las de verdad: se editan y siguen a sus celdas), con el
 * mismo estilo que las de Reportes: una serie en azul, el periodo anterior en
 * gris punteado, sin adornos. Las escribe lib/workbook.
 */
import { FONT, esc, textWidth } from './workbookXml'

/** Celdas de donde sale un dato y lo que valen hoy (para los visores que no calculan). */
type Source<T> = { ref: string; values: T[] }
export type Chart = {
  /** line: algo día por día; bars: comparar nombres, del más alto al más bajo. */
  kind: 'line' | 'bars'
  title: string
  /** Lo que dice, para quien no la ve. */
  alt: string
  /**
   * Celda de su esquina (desde 1; `dx`: píxeles más adentro) y su tamaño en
   * píxeles. Con `to` llega justo a esa celda, mida lo que mida cada columna.
   */
  at: { row: number; col: number; dx?: number; width: number; height: number; to?: { row: number; col: number } }
  /** Días (número de fecha de Excel) en una línea; nombres en barras. */
  cats: Source<string | number>
  series: { name: string; data: Source<number>; previous?: boolean }[]
  /** Formato de los números. */
  format: string
}

const BLUE = '273DC5'
const GRAY = '8F8F8E'
const TEXT = '6B6B6A'
const INK = '131313'
const GRID = 'E9E9EB'
/** Cuántas fechas caben en el eje sin encimarse. */
const TICKS = 8
/** «$250 mil», «$1.2 M» (como en la pantalla). */
const COMPACT = '[>=1000000]"$"0.0,," M";[>=1000]"$"#,##0," mil";"$"0'

const solid = (color: string) => `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`
const NONE = '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>'
const run = (size: number, color: string, bold = false) => `sz="${size * 100}" b="${bold ? 1 : 0}">${solid(color)}<a:latin typeface="${FONT}"/><a:cs typeface="${FONT}"/>`
const text = (size: number, color: string, bold = false) =>
  `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr ${run(size, color, bold)}</a:defRPr></a:pPr><a:endParaRPr lang="es-MX"/></a:p></c:txPr>`
const show = (value: boolean) =>
  `<c:showLegendKey val="0"/><c:showVal val="${value ? 1 : 0}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/>`

const strings = (s: Source<string | number>) =>
  `<c:strRef><c:f>${esc(s.ref)}</c:f><c:strCache><c:ptCount val="${s.values.length}"/>${s.values.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(String(v))}</c:v></c:pt>`).join('')}</c:strCache></c:strRef>`
const numbers = (s: Source<string | number>, format: string) =>
  `<c:numRef><c:f>${esc(s.ref)}</c:f><c:numCache><c:formatCode>${esc(format)}</c:formatCode><c:ptCount val="${s.values.length}"/>${s.values.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('')}</c:numCache></c:numRef>`

const DAY = '[$-80A]d mmm'

function lineSeries(c: Chart): string {
  const last = c.cats.values.length - 1
  return c.series.map((s, i) => {
    const color = s.previous ? GRAY : BLUE
    // Solo se escribe el número de hoy: el resto se lee en el eje
    const end = s.previous ? '' : `<c:dPt><c:idx val="${last}"/><c:marker><c:symbol val="circle"/><c:size val="8"/><c:spPr>${solid(color)}<a:ln w="19050">${solid('FFFFFF')}</a:ln></c:spPr></c:marker><c:bubble3D val="0"/></c:dPt>${
      ''}<c:dLbls><c:dLbl><c:idx val="${last}"/><c:numFmt formatCode="${esc(c.format)}" sourceLinked="0"/>${NONE}${text(10, INK, true)}<c:dLblPos val="t"/>${show(true)}</c:dLbl>${NONE}${show(false)}</c:dLbls>`
    return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${esc(s.name)}</c:v></c:tx><c:spPr><a:ln w="${s.previous ? 19050 : 28575}" cap="rnd">${solid(color)}${
      s.previous ? '<a:prstDash val="sysDash"/>' : ''}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="none"/></c:marker>${end}<c:cat>${numbers(c.cats, DAY)}</c:cat><c:val>${numbers(s.data, c.format)}</c:val><c:smooth val="0"/></c:ser>`
  }).join('')
}

const barSeries = (c: Chart) => c.series.map((s, i) =>
  `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${esc(s.name)}</c:v></c:tx><c:spPr>${solid(BLUE)}</c:spPr><c:invertIfNegative val="0"/>${
    ''}<c:dLbls><c:numFmt formatCode="${esc(c.format)}" sourceLinked="0"/>${NONE}${text(9, INK)}<c:dLblPos val="outEnd"/>${show(true)}</c:dLbls><c:cat>${strings(c.cats)}</c:cat><c:val>${numbers(s.data, c.format)}</c:val></c:ser>`).join('')

/** Ancho de un texto de 9 puntos, en píxeles. */
const px = (s: string) => textWidth(s) * 6.7
/**
 * Dónde van las barras: a la izquierda caben los nombres (hasta 40 % del
 * ancho; los más largos se parten) y a la derecha, el número de la más larga.
 */
function barsLayout(c: Chart): string {
  const { width, height } = c.at
  const longest = Math.max(...c.series.flatMap(s => s.data.values)).toLocaleString('en-US', { maximumFractionDigits: 0 })
  const x = Math.min(0.4, (Math.max(...c.cats.values.map(v => px(String(v)))) + 26) / width)
  const w = 1 - x - (px(`$${longest}`) + 18) / width
  const y = 38 / height
  return `<c:layout><c:manualLayout><c:layoutTarget val="inner"/><c:xMode val="edge"/><c:yMode val="edge"/>${
    Object.entries({ x, y, w, h: 1 - y - 12 / height }).map(([k, v]) => `<c:${k} val="${v.toFixed(4)}"/>`).join('')}</c:manualLayout></c:layout>`
}

const HAIR = `<c:spPr><a:ln w="9525">${solid(GRID)}</a:ln></c:spPr>`

function plot(c: Chart): string {
  if (c.kind === 'line') {
    const days = c.cats.values.map(Number)
    const span = Math.max(1, days[days.length - 1] - days[0])
    const step = span > 92 ? '<c:majorUnit val="1"/><c:majorTimeUnit val="months"/>' : `<c:majorUnit val="${Math.ceil(span / TICKS)}"/><c:majorTimeUnit val="days"/>`
    return `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${lineSeries(c)}<c:marker val="1"/><c:axId val="1001"/><c:axId val="1002"/></c:lineChart>${
      ''}<c:dateAx><c:axId val="1001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="${esc(DAY)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${HAIR}${text(9, TEXT)}<c:crossAx val="1002"/><c:crosses val="autoZero"/><c:auto val="0"/><c:lblOffset val="100"/><c:baseTimeUnit val="days"/>${step}</c:dateAx>${
      ''}<c:valAx><c:axId val="1002"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines>${HAIR}</c:majorGridlines><c:numFmt formatCode="${esc(COMPACT)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${text(9, TEXT)}<c:crossAx val="1001"/><c:crosses val="autoZero"/><c:crossBetween val="midCat"/></c:valAx>`
  }
  // El primero, arriba; cada barra dice su número, así que el eje de montos sobra
  return `<c:barChart><c:barDir val="bar"/><c:grouping val="clustered"/><c:varyColors val="0"/>${barSeries(c)}<c:gapWidth val="55"/><c:axId val="1001"/><c:axId val="1002"/></c:barChart>${
    ''}<c:catAx><c:axId val="1001"/><c:scaling><c:orientation val="maxMin"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${HAIR}${text(9, INK)}<c:crossAx val="1002"/><c:crosses val="autoZero"/><c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="1"/></c:catAx>${
    ''}<c:valAx><c:axId val="1002"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="1"/><c:axPos val="t"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="1001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`
}

export function chartXml(c: Chart): string {
  const title = `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="l"><a:defRPr ${run(11, INK, true)}</a:defRPr></a:pPr><a:r><a:rPr lang="es-MX" ${run(11, INK, true)}</a:rPr><a:t>${esc(c.title)}</a:t></a:r></a:p></c:rich></c:tx>${
    ''}<c:layout><c:manualLayout><c:xMode val="edge"/><c:yMode val="edge"/><c:x val="0.015"/><c:y val="0.03"/></c:manualLayout></c:layout><c:overlay val="0"/></c:title>`
  const legend = c.series.length > 1 ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${text(9, TEXT)}</c:legend>` : ''
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:date1904 val="0"/><c:roundedCorners val="0"/>${
    ''}<c:chart>${title}<c:autoTitleDeleted val="0"/><c:plotArea>${c.kind === 'bars' ? barsLayout(c) : '<c:layout/>'}${plot(c)}<c:spPr><a:noFill/></c:spPr></c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>${
    ''}<c:spPr>${solid('FFFFFF')}<a:ln w="9525">${solid('DCDCDE')}</a:ln></c:spPr>${text(9, TEXT)}</c:chartSpace>`
}
