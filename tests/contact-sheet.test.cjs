// Un contacto como renglón de Excel: las dos descargas, la sugerencia de
// columnas al importar y qué filas entran.
require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  contactColumns, contactSheetHeaders, contactSheetSummary, guessContactMapping, buildContactImport, CONTACT_IMPORT_FIELDS,
} = require('../lib/contactSheet.ts')

const ana = {
  name: 'Ana López', phone: '522221112233', email: 'ana@correo.mx', company: 'Pinturas Ana', segment: 'Pintor',
  acquisition_channel: 'Visita', zone: 'Cholula', address: 'Calle 1', colonia: 'Centro', postal_code: '72000',
  line_type: 'whatsapp', commercial_status: 'cotizacion', owner_name: 'Sofía', next_action: 'Llamar', next_action_at: '2026-12-15',
  last_note: 'Pidió precio', created_at: '2026-12-01T05:00:00Z',
}

/** Los renglones de una descarga, por encabezado. */
const contactSheetRows = (list, opts) => list.map(c => Object.fromEntries(contactColumns(opts).map(col => [col.header, col.value(c) ?? ''])))

test('copia completa: con zona y tipo de línea, sin perder ninguna columna de antes', () => {
  assert.deepEqual(contactSheetHeaders('backup'), [
    'Nombre', 'Teléfono', 'Tipo de línea', 'Correo', 'Empresa', 'Segmento', 'Canal', 'Avance', 'Responsable', 'Próxima acción', 'Fecha próxima',
    'Zona', 'Dirección', 'Colonia', 'C.P.', 'Última nota', 'Fecha registro',
  ])
  const [row] = contactSheetRows([ana], { profile: 'backup', timezone: 'America/Mexico_City' })
  assert.equal(row['Teléfono'], '2221112233')
  assert.equal(row['Tipo de línea'], 'Con WhatsApp')
  assert.equal(row['Zona'], 'Cholula')
  assert.equal(row['Fecha registro'], '2026-11-30')   // su día en la tienda, no el de UTC
  assert.equal(row['Responsable'], 'Sofía')
  assert.equal(row['Avance'], 'Cotización')
  // Sin fecha, la próxima acción no se muestra
  const [none] = contactSheetRows([{ ...ana, next_action_at: null, phone: null, line_type: null }], { profile: 'backup' })
  assert.equal(none['Próxima acción'], '')
  assert.equal(none['Tipo de línea'], 'Sin teléfono')
})

test('lista de Contactos: lo mismo que la copia y el teléfono para SMS, y el aviso las nombra', () => {
  const sms = 'Para SMS (52+)'
  assert.ok(contactSheetHeaders('list').includes(sms))
  assert.deepEqual(contactSheetHeaders('list').filter(h => h !== sms), contactSheetHeaders('backup'))
  const [row] = contactSheetRows([ana], { profile: 'list' })
  assert.equal(row['Para SMS (52+)'], '522221112233')
  assert.equal(contactSheetSummary('list'),
    'nombre, teléfono, tipo de línea, teléfono para SMS, correo, empresa, segmento, canal, avance, responsable, próxima acción, fecha próxima, zona, dirección, colonia, C.P., última nota y fecha de registro')
})

test('columnas: primero las que se llaman igual y ninguna dos veces', () => {
  // «Tipo de línea» empieza como «tipo», pero el segmento es «Segmento»
  assert.deepEqual(guessContactMapping(['Tipo de línea', 'Nombre', 'Segmento', 'Teléfono']),
    { name: 'Nombre', phone: 'Teléfono', segment: 'Segmento' })
  // Sin columna de segmento, «Tipo de línea» no se sugiere como segmento
  assert.equal(guessContactMapping(['Nombre', 'Tipo de línea']).segment, undefined)
  // Lo de siempre: empieza igual, sin acentos ni mayúsculas
  assert.deepEqual(guessContactMapping(['NOMBRE COMPLETO', 'Tel. celular', 'Giro del negocio', 'CP']),
    { name: 'NOMBRE COMPLETO', phone: 'Tel. celular', segment: 'Giro del negocio', postal_code: 'CP' })
})

test('importar: nombre y teléfono de 10 dígitos; correo malo y textos largos se arreglan', () => {
  const mapping = { name: 'N', phone: 'T', email: 'C', postal_code: 'P', company: 'E' }
  const plan = buildContactImport([
    { N: ' Ana ', T: '+52 1 222 111 2233', C: 'ana@correo', P: 'CP 72000-1', E: 'x'.repeat(250) },
    { N: '', T: '2221112233' },
    { N: 'Beto', T: '123' },
    { N: 'Carla', T: '' },
  ], mapping)
  assert.deepEqual([plan.invalid, plan.noName, plan.badEmail], [2, 1, 1])
  assert.deepEqual(plan.valid, [{ name: 'Ana', phone: '2221112233', email: '', postal_code: '72000', company: 'x'.repeat(200) }])
})

test('descargar y volver a subir: las columnas se reconocen solas', () => {
  for (const profile of ['list', 'backup']) {
    const rows = contactSheetRows([ana], { profile })
    const mapping = guessContactMapping(Object.keys(rows[0]))
    assert.deepEqual(mapping, {
      name: 'Nombre', phone: 'Teléfono', email: 'Correo', company: 'Empresa', address: 'Dirección',
      postal_code: 'C.P.', segment: 'Segmento', acquisition_channel: 'Canal',
    }, profile)
    const plan = buildContactImport(rows, mapping)
    assert.deepEqual(plan.valid, [{
      name: 'Ana López', phone: '2221112233', email: 'ana@correo.mx', company: 'Pinturas Ana', address: 'Calle 1',
      postal_code: '72000', segment: 'Pintor', acquisition_channel: 'Visita',
    }])
    assert.equal(Object.keys(mapping).length, CONTACT_IMPORT_FIELDS.length)
  }
})

test('archivo: los encabezados pueden no estar en la fila 1 y las filas vacías no cuentan', () => {
  const { sheetFromGrid } = require('../lib/sheetFile.ts')
  const sheet = sheetFromGrid([['Clientes de diciembre', '', ''], ['', '', ''], [' Nombre ', 'Teléfono', ''], ['Ana', 2221112233, ''], ['', '', ''], ['Beto', '', 'x']])
  assert.deepEqual(sheet.headers, ['Nombre', 'Teléfono'])
  assert.deepEqual(sheet.rows, [{ Nombre: 'Ana', 'Teléfono': 2221112233, '': '' }, { Nombre: 'Beto', 'Teléfono': '', '': 'x' }])
  assert.deepEqual(guessContactMapping(sheet.headers), { name: 'Nombre', phone: 'Teléfono' })
})

test('teléfono en cualquier descarga: 10 dígitos; uno de otro país, completo', () => {
  const { sheetPhone } = require('../lib/phone.ts')
  assert.equal(sheetPhone('+52 1 222 111 2233'), '2221112233')
  assert.equal(sheetPhone('222 111 2233'), '2221112233')
  assert.equal(sheetPhone('15551234567'), '15551234567')
  assert.equal(sheetPhone(null), '')
})
