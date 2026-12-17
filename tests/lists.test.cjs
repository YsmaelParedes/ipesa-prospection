// Listas largas de .in(): se parten para que quepan en la dirección (lib/paged.ts).
const { test } = require('node:test')
const assert = require('node:assert/strict')
require('./register-typescript.cjs')
const { byList, listParts } = require('../lib/paged.ts')

const uuids = n => Array.from({ length: n }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
const size = part => part.reduce((n, v) => n + encodeURIComponent(v).length + 3, 0)

test('listParts: cada trozo cabe en la dirección, sin repetir ni perder valores', () => {
  const list = uuids(500)
  const parts = listParts([...list, ...list])
  assert.deepEqual(parts.flat(), list)
  assert.ok(parts.every(p => p.length && size(p) <= 1200))
  assert.deepEqual(listParts([]), [])
  // Un valor enorme (la dirección de un aviso push) va solo, no se pierde
  const long = 'https://push.example/' + 'x'.repeat(2000)
  assert.deepEqual(listParts(['a', long, 'b']), [['a'], [long], ['b']])
})

test('byList: junta las filas en el orden de la lista, con pocas consultas a la vez', async () => {
  let now = 0, most = 0
  const list = uuids(400)
  const rows = await byList(list, async part => {
    most = Math.max(most, ++now)
    await new Promise(r => setTimeout(r, part[0] === list[0] ? 15 : 1))  // el primero tarda más
    now--
    return { data: part.map(id => ({ id })), error: null }
  })
  assert.deepEqual(rows.map(r => r.id), list)
  assert.equal(most, 6)
  assert.deepEqual(await byList([], () => assert.fail('no debe consultar')), [])
})

test('byList: el error de un trozo se lanza y no se piden más', async () => {
  let asked = 0
  await assert.rejects(byList(uuids(2000), async () => ({ data: null, error: (asked++, new Error('sin base')) })), /sin base/)
  assert.ok(asked <= 6)
})
