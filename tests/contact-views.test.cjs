// Vistas y filtros de Contactos (lib/contactList.ts): lo que se le pide al servidor.
const { test } = require('node:test')
const assert = require('node:assert/strict')
require('./register-typescript.cjs')
const { CONTACT_VIEWS, NO_FOLLOWUP, STAGE_OPTIONS, contactParams, stageCount, stageLabel, viewCount } = require('../lib/contactList.ts')

const NONE = { view: 'todos', segment: [], zone: [], status: [], line: [], owner: [], channel: [], q: '' }
const params = f => contactParams({ ...NONE, ...f }).map(p => p.join('='))
const FACETS = {
  total: 12, segment: {}, channel: {}, zone: {}, owner: { none: 3 },
  status: { nuevo: 6, cotizacion: 2, cliente: 3 }, line: { whatsapp: 7, fijo: 1, sin_verificar: 2, sin_telefono: 2 },
  no_contestan: 4, sin_seguimiento: 5,
}

test('cada vista pide lo suyo', () => {
  assert.deepEqual(params({}), [])
  assert.deepEqual(params({ view: 'whatsapp' }), ['line=whatsapp'])
  assert.deepEqual(params({ view: 'cotizacion' }), ['status=cotizacion'])
  assert.deepEqual(params({ view: 'clientes' }), ['status=cliente'])
  assert.deepEqual(params({ view: 'no_contestan' }), ['no_answer=1'])
  assert.deepEqual(params({ view: 'sin_telefono' }), ['line=sin_telefono'])
})

test('la vista se junta con los demás filtros y manda en el suyo', () => {
  assert.deepEqual(params({ view: 'cotizacion', zone: ['Puebla', 'Atlixco'], status: ['nuevo'], line: ['fijo'], owner: ['none'], q: 'hotel' }),
    ['zone=Puebla', 'zone=Atlixco', 'status=cotizacion', 'line=fijo', 'owner=none', 'q=hotel'])
  assert.deepEqual(params({ view: 'whatsapp', status: ['nuevo', NO_FOLLOWUP], line: ['fijo'] }), ['status=nuevo', 'status=sin_seguimiento', 'line=whatsapp'])
})

test('los conteos de las pestañas y del avance', () => {
  assert.deepEqual(CONTACT_VIEWS.map(v => viewCount(v.key, FACETS)), [12, 7, 2, 3, 4, 2])
  // La base de antes no cuenta todavía los que no contestan: sin número, no «0»
  assert.equal(viewCount('no_contestan', { ...FACETS, no_contestan: undefined }), undefined)
  assert.equal(stageCount(NO_FOLLOWUP, FACETS), 5)
  assert.equal(stageCount('depurar', FACETS), 0)
  assert.deepEqual(STAGE_OPTIONS.map(stageLabel), ['Prospecto', 'Contactado', 'Cotización', 'Cliente', 'No interesado', 'Número incorrecto', 'Sin seguimiento'])
})
