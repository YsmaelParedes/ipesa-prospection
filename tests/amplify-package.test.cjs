// Último paso al publicar en Amplify (scripts/aws/package.mjs): páginas y
// código los contesta Next, comprimidos. Si el adaptador cambia, debe fallar.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const load = () => import('../scripts/aws/package.mjs')
const SERVER = 'const nextConfig = {"compress":false,"images":{}};'
const manifest = () => ({
  version: 1,
  routes: [
    { source: '^/_next/static/.*$', target: { kind: 'static', cacheControl: 'public, max-age=31536000, immutable' }, headers: { 'cache-control': 'public, max-age=31536000, immutable' }, fallback: { kind: 'static' } },
    { source: '^(?:\\/contactos)(?:\\/$)?$', methods: ['GET', 'HEAD'], target: { kind: 'rewrite', targetUri: '/contactos.html', cacheControl: 'public, max-age=3600' }, fallback: { kind: 'compute', computeName: 'default' } },
    { source: '^(?:\\/og)(?:\\/$)?$', methods: ['GET', 'HEAD'], target: { kind: 'rewrite', targetUri: '/og.png', cacheControl: 'public, max-age=3600' } },
    { source: '^/.*$', target: { kind: 'static' }, fallback: { kind: 'compute', computeName: 'default' } },
  ],
})

test('las páginas y el código los contesta Next; lo demás queda igual', async () => {
  const { tunePackage } = await load()
  const before = manifest(), { manifest: after, server, pages } = tunePackage(before, SERVER)
  assert.equal(pages, 1)
  assert.match(server, /"compress":true/)
  const answer = url => after.routes.find(r => new RegExp(r.source).test(url))
  const next = { kind: 'compute', computeName: 'default' }
  assert.deepEqual(answer('/contactos').target, next)
  assert.deepEqual(answer('/contactos').methods, ['GET', 'HEAD'])
  for (const file of ['/_next/static/chunks/a.js', '/_next/static/chunks/b.css']) {
    assert.deepEqual(answer(file).target, next)
    assert.equal(answer(file).headers['cache-control'], 'public, max-age=31536000, immutable')
  }
  assert.equal(answer('/_next/static/media/letra.woff2').target.kind, 'static')
  assert.equal(answer('/og').target.targetUri, '/og.png')
  assert.equal(answer('/robots.txt').target.kind, 'static')
})

test('si el adaptador cambia de forma, no se publica', async () => {
  const { tunePackage } = await load()
  assert.throws(() => tunePackage(manifest(), 'const nextConfig = {};'), /compress/)
  assert.throws(() => tunePackage({ routes: manifest().routes.slice(1) }, SERVER), /rutas cambiaron/)
  assert.throws(() => tunePackage({ routes: manifest().routes.slice(0, 1) }, SERVER), /rutas cambiaron/)
})

test('la publicación usa este paso y una versión fija del adaptador', () => {
  assert.match(fs.readFileSync(path.join(root, 'amplify.jsonc'), 'utf8'), /"build": "npx @aws-amplifygen3\/adapter-nextjs && node scripts\/aws\/package\.mjs"/)
  assert.match(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).devDependencies['@aws-amplifygen3/adapter-nextjs'], /^\d+\.\d+\.\d+$/)
})
