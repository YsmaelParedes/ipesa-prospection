require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { clientIp } = require('../lib/clientIp.ts')

const req = headers => ({ headers: new Headers(headers) })

test('la que escribe CloudFront, sin el puerto (IPv4 e IPv6)', () => {
  assert.equal(clientIp(req({ 'cloudfront-viewer-address': '203.0.113.7:4711' })), '203.0.113.7')
  assert.equal(clientIp(req({ 'cloudfront-viewer-address': '2001:db8::1:4711' })), '2001:db8::1')
})

test('nunca cree lo que puede inventar el visitante', () => {
  const forged = { 'x-forwarded-for': '1.2.3.4, 203.0.113.7, 3.172.118.66', 'x-real-ip': '1.2.3.4' }
  assert.equal(clientIp(req({ ...forged, 'cloudfront-viewer-address': '203.0.113.7:4711' })), '203.0.113.7')
  assert.equal(clientIp(req(forged)), 'unknown')
  assert.equal(clientIp(req({ 'cloudfront-viewer-address': 'basura' })), 'unknown')
  assert.equal(clientIp(req({})), 'unknown')
})
