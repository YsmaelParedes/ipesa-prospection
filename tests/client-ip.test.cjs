require('./register-typescript.cjs')
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { clientIp } = require('../lib/clientIp.ts')

const req = headers => ({ headers: new Headers(headers) })
afterEach(() => { delete process.env.AMPLIFY_DEPLOYMENT_ID })

test('Vercel: la primera de x-forwarded-for; ignora la cabecera de CloudFront (ahí se puede inventar)', () => {
  assert.equal(clientIp(req({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' })), '203.0.113.7')
  assert.equal(clientIp(req({ 'x-forwarded-for': '203.0.113.7', 'cloudfront-viewer-address': '9.9.9.9:1' })), '203.0.113.7')
  assert.equal(clientIp(req({ 'x-real-ip': '203.0.113.8' })), '203.0.113.8')
  assert.equal(clientIp(req({})), 'unknown')
})

test('Amplify: la que escribe CloudFront, sin el puerto (IPv4 e IPv6)', () => {
  process.env.AMPLIFY_DEPLOYMENT_ID = 'x'
  assert.equal(clientIp(req({ 'cloudfront-viewer-address': '203.0.113.7:4711' })), '203.0.113.7')
  assert.equal(clientIp(req({ 'cloudfront-viewer-address': '2001:db8::1:4711' })), '2001:db8::1')
})

test('Amplify: nunca cree lo que puede inventar el visitante', () => {
  process.env.AMPLIFY_DEPLOYMENT_ID = 'x'
  const forged = { 'x-forwarded-for': '1.2.3.4, 203.0.113.7, 3.172.118.66', 'x-real-ip': '1.2.3.4' }
  assert.equal(clientIp(req({ ...forged, 'cloudfront-viewer-address': '203.0.113.7:4711' })), '203.0.113.7')
  assert.equal(clientIp(req(forged)), 'unknown')
  assert.equal(clientIp(req({ 'cloudfront-viewer-address': 'basura' })), 'unknown')
})
