// El motor que escribe los Excel (lib/workbook): el archivo se vuelve a leer
// igual y sus partes están completas y en el orden que pide el estándar.
const { bytesOf, partsOf, readBack } = require('./read-workbook.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { colName, sheetRef } = require('../lib/workbook.ts')

const sheet = (rows, extra = {}) => ({ name: 'Hoja', widths: [], rows: rows.map(cells => ({ cells: cells.map(c => (c !== null && typeof c === 'object' ? c : { v: c })) })), ...extra })

/** Abre y cierra bien cada etiqueta (un XML roto no abre en Excel). */
function wellFormed(xml, path) {
  const open = []
  for (const [, close, name, self] of xml.matchAll(/<(\/?)([A-Za-z][\w:.-]*)(?:\s+[\w:.-]+="[^"<]*")*\s*(\/?)>/g)) {
    if (close) assert.equal(open.pop(), name, path)
    else if (!self) open.push(name)
  }
  assert.deepEqual(open, [], path)
  // Fuera de las etiquetas no queda ningún «<» ni un «&» suelto
  const text = xml.replace(/<\?xml[^>]*\?>|<\/?[A-Za-z][\w:.-]*(?:\s+[\w:.-]+="[^"<]*")*\s*\/?>/g, '')
  assert.doesNotMatch(text, /<|&(?!(?:amp|lt|gt|quot);)/, path)
}

const chart = {
  kind: 'bars', title: 'Vendido <por> zona', alt: 'Centro & Cholula', at: { row: 1, col: 4, width: 400, height: 200 },
  cats: { ref: "'Hoja'!$A$2:$A$3", values: ['Centro', 'Cholula'] }, series: [{ name: 'Vendido', data: { ref: "'Hoja'!$B$2:$B$3", values: [5, 3] } }], format: '"$"#,##0',
}
const full = sheet([['Zona', 'Vendido'], ['Centro', 5], ['Cholula', 3]], {
  widths: [20, 12], freeze: { rows: 1, cols: 1 }, table: { row: 1, headers: ['Zona', 'Vendido'], count: 2 },
  rules: [{ ref: 'B2:B3', kind: 'bar', color: '9AA6EC' }, { ref: 'A2:A3', kind: 'equals', value: 'Centro', color: '000000', fill: 'FFFFFF' }, { ref: 'B2:B3', kind: 'above', than: 0, color: '000000' }],
  choices: [{ ref: 'A2:A9', title: 'Zona', text: 'Elige «una» & ya', options: ['Centro', 'Cholula'], strict: 'Elige una' }],
  links: [{ ref: 'A2', sheet: "D'Ana" }], textNumbers: ['A2:A3'], charts: [chart], tabColor: 'E50A26', gridLines: false, print: { headerRow: 1 },
})

test('los textos salen tal cual: nada se vuelve fórmula ni rompe el archivo', () => {
  const texts = ['=1+1', '+52 222', '@todos', '<b>&"\'</b>', '👍 año', '  con espacios ', 'dos\nrenglones', '_x0041_', '007', 'x'.repeat(40_000)]
  const wb = readBack([sheet(texts.map(t => [t]))])
  const cells = texts.map((_, i) => wb.Sheets.Hoja[`A${i + 1}`])
  assert.deepEqual(cells.slice(0, 9).map(c => [c.t, c.v]), texts.slice(0, 9).map(t => ['s', t]))
  assert.equal(cells[9].v.length, 32_767)   // lo más que cabe en una celda
  assert.ok(cells.every(c => !c.f))
  // Lo que XML no acepta (llega en textos pegados) se quita; lo demás sigue
  assert.equal(readBack([sheet([['Ana\u0000\u0008\uFFFF López\r\nCentro']])]).Sheets.Hoja.A1.v, 'Ana López\nCentro')
})

test('números, vacíos y fórmulas con su resultado', () => {
  const ws = readBack([sheet([[0, -2.5, null, '', { v: Number.NaN }, { f: 'SUM(A1:B1)', v: -2.5 }, { f: 'IF(A1=0,"",1)', v: '' }]])]).Sheets.Hoja
  assert.deepEqual([ws.A1.v, ws.B1.v, ws.C1, ws.D1, ws.E1], [0, -2.5, undefined, undefined, undefined])
  assert.deepEqual([ws.F1.f, ws.F1.v], ['SUM(A1:B1)', -2.5])
  assert.equal(ws.G1.f, 'IF(A1=0,"",1)')
})

test('columnas y hojas dentro de una fórmula', () => {
  assert.deepEqual([1, 26, 27, 52, 703].map(colName), ['A', 'Z', 'AA', 'AZ', 'AAA'])
  assert.equal(sheetRef("Lista D'Ana"), "'Lista D''Ana'")
})

test('el archivo está completo: cada parte existe, está bien escrita y se anuncia', () => {
  const parts = partsOf(bytesOf([full, { ...full, name: "D'Ana", links: [] }, sheet([['x']], { name: 'Sola' })], { footer: 'Pinturas Ana & Hijos' }))
  for (const [path, xml] of Object.entries(parts)) wellFormed(xml, path)
  assert.equal(Object.keys(parts)[0], '[Content_Types].xml')
  const announced = [...parts['[Content_Types].xml'].matchAll(/PartName="\/([^"]+)"/g)].map(m => m[1])
  assert.deepEqual(announced.filter(p => !parts[p]), [])
  assert.deepEqual(Object.keys(parts).filter(p => !p.endsWith('.rels') && p !== '[Content_Types].xml' && !announced.includes(p)), [])
  for (const [path, xml] of Object.entries(parts)) {
    if (!path.endsWith('.rels')) continue
    const from = path.replace('_rels/', '').replace(/\.rels$/, '')
    for (const [, target] of xml.matchAll(/Target="([^"]+)"/g)) {
      const to = new URL(target, `file:///${from}`).pathname.slice(1)
      assert.ok(parts[to], `${path} apunta a ${to}`)
    }
  }
  // «&» en el pie de página es un código: el del nombre va doble
  assert.match(parts['xl/worksheets/sheet1.xml'], /&amp;L&amp;8Pinturas Ana &amp;&amp; Hijos&amp;R/)
  // Los nombres de las tablas no se repiten
  const names = Object.entries(parts).filter(([p]) => p.startsWith('xl/tables/')).map(([, x]) => /displayName="([^"]+)"/.exec(x)[1])
  assert.deepEqual(names, ['Hoja', 'D_Ana'])
})

test('los elementos de la hoja van en el orden del estándar (si no, Excel ofrece «reparar»)', () => {
  const ORDER = ['sheetPr', 'dimension', 'sheetViews', 'sheetFormatPr', 'cols', 'sheetData', 'conditionalFormatting', 'dataValidations', 'hyperlinks', 'pageMargins', 'pageSetup', 'headerFooter', 'ignoredErrors', 'drawing', 'tableParts', 'extLst']
  const xml = partsOf(bytesOf([full, { ...full, name: "D'Ana" }]))['xl/worksheets/sheet1.xml']
  let depth = 0
  const top = []
  for (const [, close, name, self] of xml.matchAll(/<(\/?)([A-Za-z][\w:.-]*)[^>]*?(\/?)>/g)) {
    if (close) { depth--; continue }
    if (depth === 1) top.push(name)
    if (!self) depth++
  }
  assert.deepEqual([...new Set(top)], ORDER)
  assert.deepEqual(top, [...top].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)))
  // Cada barra se une con su versión de Excel 2010 por el mismo id
  const ids = [...xml.matchAll(/\{6D617469-[^}]+\}/g)].map(m => m[0])
  assert.equal(ids.length, 2)
  assert.equal(ids[0], ids[1])
})

test('una tabla con encabezados repetidos o vacíos sale sin filtros, no rota', () => {
  for (const headers of [['Precio', 'precio'], ['Zona', ' ']]) {
    const parts = partsOf(bytesOf([sheet([headers, ['a', 'b']], { table: { row: 1, headers, count: 1 } })]))
    assert.ok(!Object.keys(parts).some(p => p.startsWith('xl/tables/')))
    assert.doesNotMatch(parts['xl/worksheets/sheet1.xml'], /tableParts/)
  }
})
