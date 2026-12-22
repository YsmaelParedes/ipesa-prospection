// Para las pruebas de los Excel: escribir el archivo de verdad y volver a
// leerlo, como lo haría quien lo abre o lo sube a Matices.
require('./register-typescript.cjs')
const XLSX = require('xlsx')
const { unzipSync, strFromU8 } = require('fflate')
const { workbookBytes, colName } = require('../lib/workbook.ts')
const { readSheet } = require('../lib/sheetFile.ts')

const bytesOf = (sheets, extra = {}) => workbookBytes({ title: 'Prueba', author: 'Matices', created: new Date('2026-12-22T20:05:00Z'), sheets, ...extra })

/** Las partes del archivo: { 'xl/workbook.xml': '<…>' }. */
const partsOf = bytes => Object.fromEntries(Object.entries(unzipSync(bytes)).map(([path, data]) => [path, strFromU8(data)]))

/** El archivo leído por SheetJS. */
const readBack = sheets => XLSX.read(bytesOf(sheets))

/** Los renglones de una hoja por encabezado, leídos igual que al importar. */
const importRows = (sheets, wanted) => readSheet(new File([bytesOf(sheets)], 'prueba.xlsx'), wanted)

/** Los renglones de la tabla de una hoja, por encabezado: el valor de cada celda. */
function tableRows(sheet, header = sheet.freeze?.rows ?? 1) {
  const heads = sheet.rows[header - 1].cells.map(c => c.v)
  return sheet.rows.slice(header, header + (sheet.table?.count ?? 0)).map(r => Object.fromEntries(heads.map((h, i) => [h, r.cells[i]?.v ?? null])))
}

/* ── Calcular las fórmulas ────────────────────────────────────────────────── */
const FUNCTIONS = {
  IF: (test, yes, no) => (test ? yes : no),
  ROUND: (n, d) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d,
  SUM: list => list.reduce((n, v) => n + (typeof v === 'number' ? v : 0), 0),
  SUBTOTAL: (kind, list) => (kind === 109 ? FUNCTIONS.SUM(list) : list.filter(v => v !== null && v !== '').length),
  COUNTIF: (list, wanted) => list.filter(v => v === wanted).length,
  SUMIF: (list, wanted, amounts) => list.reduce((n, v, i) => n + (v === wanted ? Number(amounts[i]) || 0 : 0), 0),
  TEXT: n => n.toLocaleString('en-US'),
}
const columnNumber = letters => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0)

/**
 * El valor de una fórmula de las que escribe Matices, a partir de las celdas a
 * las que apunta (no de lo que se guardó con ella). Una que use algo que aquí
 * no está, falla: hay que agregarlo.
 */
function calculate(sheets, sheet, formula) {
  const at = (sh, col, row) => {
    const cell = sh.rows[row - 1]?.cells[columnNumber(col) - 1]
    return cell?.f ? calculate(sheets, sh, cell.f) : cell?.v ?? null
  }
  const cells = ref => {
    const [, name, c1, r1, c2, r2] = /^(?:'((?:[^']|'')+)'!)?\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/.exec(ref)
    const sh = name ? sheets.find(s => s.name === name.replace(/''/g, "'")) : sheet
    if (!sh) throw new Error(`No existe la hoja de ${ref}`)
    if (!c2) return at(sh, c1, Number(r1)) ?? 0   // una celda vacía vale cero
    const out = []
    for (let r = Number(r1); r <= Number(r2); r++) for (let c = columnNumber(c1); c <= columnNumber(c2); c++) out.push(at(sh, colName(c), r))
    return out
  }
  const code = formula.replace(
    /"(?:[^"]|"")*"|(?:'(?:[^']|'')+'!)?\$?[A-Z]+\$?\d+(?::\$?[A-Z]+\$?\d+)?|[A-Z]+(?=\()|=|&/g,
    t => (t.startsWith('"') ? JSON.stringify(t.slice(1, -1).replace(/""/g, '"')) : t === '=' ? '===' : t === '&' ? '+' : /^[A-Z]+$/.test(t) ? `F.${t}` : `cells(${JSON.stringify(t)})`),
  )
  return new Function('F', 'cells', `return (${code})`)(FUNCTIONS, cells)
}

/** Las fórmulas que no dan lo que se guardó con ellas: «Resumen!C7: … dice 5, da 7». */
function wrongFormulas(sheets) {
  const same = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a)) : (a ?? '') === (b ?? ''))
  let count = 0
  const wrong = sheets.flatMap(sh => sh.rows.flatMap((r, i) => r.cells.flatMap((c, j) => {
    if (!c?.f) return []
    count++
    const value = calculate(sheets, sh, c.f)
    return same(c.v, value) ? [] : [`${sh.name}!${colName(j + 1)}${i + 1}: ${c.f} dice ${c.v}, da ${value}`]
  })))
  return { count, wrong }
}

/** Las gráficas cuyos valores guardados no son los de sus celdas. */
const wrongCharts = sheets => sheets.flatMap(sh => (sh.charts ?? []).flatMap(chart =>
  [chart.cats, ...chart.series.map(s => s.data)].flatMap(({ ref, values }) => {
    const cells = calculate(sheets, sh, ref)
    return JSON.stringify(cells) === JSON.stringify(values) ? [] : [`${chart.title}: ${ref} tiene ${JSON.stringify(cells)}, la gráfica ${JSON.stringify(values)}`]
  })))

module.exports = { XLSX, bytesOf, partsOf, readBack, importRows, tableRows, wrongFormulas, wrongCharts }
