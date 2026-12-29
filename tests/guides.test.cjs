// Guías del sitio público y lo que Google lee de él (lib/guides.ts, lib/site.ts).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const XLSX = require('xlsx')
require('./register-typescript.cjs')
const { DOWNLOADS_BASE, GUIDES, guideDate, guideHref } = require('../lib/guides.ts')
const { PUBLIC_PAGES, PRIVATE_PATHS, organizationJsonLd } = require('../lib/site.ts')
const { IPESA_CASE } = require('../lib/cases.ts')
const { GIROS } = require('../app/inicio/para-tu-tienda/giros.ts')
const { buildContactImport, guessContactMapping } = require('../lib/contactSheet.ts')
const sitemap = require('../app/sitemap.ts').default

const fileOf = guide => path.join(__dirname, '..', 'public', DOWNLOADS_BASE, guide.file.name)
const sheet = (guide, name) => XLSX.utils.sheet_to_json(XLSX.read(fs.readFileSync(fileOf(guide))).Sheets[name], { defval: '', raw: false })
const guide = slug => GUIDES.find(g => g.slug === slug)

test('guías: cada una cabe en Google, está en el sitemap y su plantilla existe', () => {
  const paths = PUBLIC_PAGES.map(p => p.path)
  assert.equal(new Set(paths).size, paths.length, 'direcciones repetidas en el sitemap')
  for (const g of GUIDES) {
    assert.ok(`${g.seoTitle} · Matices`.length <= 65, g.seoTitle)
    assert.ok(g.desc.length <= 160, `${g.slug}: ${g.desc.length}`)
    assert.match(g.updated, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(g.updated >= g.published)
    assert.ok(paths.includes(guideHref(g.slug)))
    if (g.file) assert.ok(fs.existsSync(fileOf(g)), g.file.name)
  }
  assert.equal(guideDate('2026-12-08'), '8 de diciembre de 2026')
})

test('caso de cliente: está en el sitemap con la fecha de sus cifras', () => {
  const page = PUBLIC_PAGES.find(p => p.path === IPESA_CASE.path)
  assert.equal(page?.updated, IPESA_CASE.updated)
  assert.equal(IPESA_CASE.cutoff, guideDate(IPESA_CASE.updated))
  assert.ok(`${IPESA_CASE.store}: de Excel a Matices · Matices`.length <= 60)
})

test('giros: título y descripción caben en Google y todos traen preguntas', () => {
  for (const g of GIROS) {
    assert.ok(`${g.title} · Matices`.length <= 60, g.title)
    assert.ok(g.description.length <= 160, `${g.slug}: ${g.description.length}`)
    assert.ok(g.faq.length >= 3)
    for (const f of g.faq) assert.doesNotMatch(f.a, /undefined|null|NaN/)
  }
})

test('sitemap: fecha solo donde es real, y nada privado', () => {
  const entries = sitemap()
  assert.equal(entries.length, PUBLIC_PAGES.length)
  assert.ok(entries.some(e => e.lastModified), 'las guías llevan fecha')
  assert.ok(entries.some(e => !e.lastModified), 'lo demás no inventa fecha')
  for (const p of PUBLIC_PAGES) assert.ok(!PRIVATE_PATHS.some(x => p.path.startsWith(x)), p.path)
  assert.ok(organizationJsonLd()[0].sameAs.every(u => u.startsWith('https://')))
})

test('la plantilla de clientes se importa en Matices tal cual', () => {
  const rows = sheet(guide('base-de-datos-de-clientes-excel'), 'Clientes').filter(r => r.Nombre)
  assert.equal(rows.length, 3)
  const mapping = guessContactMapping(Object.keys(rows[0]))
  assert.deepEqual(mapping, {
    name: 'Nombre', phone: 'Teléfono', email: 'Correo', company: 'Empresa',
    address: 'Dirección', postal_code: 'C.P.', segment: 'Segmento', acquisition_channel: 'Canal',
  })
  const { valid, invalid, noName, badEmail } = buildContactImport(rows, mapping)
  assert.deepEqual([valid.length, invalid, noName, badEmail], [3, 0, 0, 0])
})

test('el formato de cotizaciones trae sus tres hojas y las columnas que explica la guía', () => {
  const g = guide('seguimiento-de-cotizaciones')
  assert.deepEqual(XLSX.read(fs.readFileSync(fileOf(g))).SheetNames, ['Cotizaciones', 'Resumen', 'Cómo usarla'])
  assert.deepEqual(Object.keys(sheet(g, 'Cotizaciones')[0]), [
    'Folio', 'Fecha', 'Cliente', 'Teléfono', 'Qué le cotizaste', 'Monto', 'Estado',
    'Último contacto', 'Siguiente contacto', 'Vendedor', 'Notas',
  ])
})
