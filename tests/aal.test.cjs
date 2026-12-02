require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { aalOf, needsMfa } = require('../lib/aal.ts')

const jwt = claims => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`

test('aalOf: lee el nivel de verificación del token', () => {
  assert.equal(aalOf(jwt({ aal: 'aal2', sub: 'u' })), 'aal2')
  assert.equal(aalOf(jwt({ aal: 'aal1' })), 'aal1')
  // Con acentos en los datos del usuario (el JSON trae UTF-8)
  assert.equal(aalOf(jwt({ aal: 'aal2', user_metadata: { display_name: 'José Núñez' } })), 'aal2')
})

test('needsMfa: solo a quien activó su app y aún no escribe el código', () => {
  const verified = [{ status: 'verified' }]
  assert.equal(needsMfa(verified, jwt({ aal: 'aal1' })), true)
  assert.equal(needsMfa(verified, jwt({ aal: 'aal2' })), false)
  assert.equal(needsMfa([], jwt({ aal: 'aal1' })), false)
  assert.equal(needsMfa([{ status: 'unverified' }], jwt({ aal: 'aal1' })), false)
  assert.equal(needsMfa(undefined, jwt({ aal: 'aal1' })), false)
  assert.equal(needsMfa(verified, 'basura'), true)
})

test('aalOf: sin token, sin nivel o basura → null (cuenta como sin verificar)', () => {
  assert.equal(aalOf(undefined), null)
  assert.equal(aalOf(''), null)
  assert.equal(aalOf('sin-puntos'), null)
  assert.equal(aalOf('x.@@@.y'), null)
  assert.equal(aalOf(jwt({ sub: 'u' })), null)
  assert.equal(aalOf(jwt({ aal: 'aal3' })), null)
})
