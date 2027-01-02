require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { SCREENS, screenAccess, settingsTabOpen, screenAt, viewerOf } = require('../lib/screenAccess.ts')

const ALL = { whatsapp: true, campaigns: true, formulas: true }
const NONE = { whatsapp: false, campaigns: false, formulas: false }
const CUBETA = { reports: true, salesTeam: true, mail: true }
const LITRO = { reports: false, salesTeam: false, mail: false }
const viewer = (isAdmin, modules = ALL, features = CUBETA) => ({ isAdmin, modules, features })

test('WhatsApp sin conectar: al administrador se le ofrece, al vendedor no se le muestra', () => {
  assert.deepEqual(screenAccess('conversaciones', viewer(true, NONE)), { verdict: 'offer', missing: 'whatsapp' })
  assert.deepEqual(screenAccess('conversaciones', viewer(false, NONE)), { verdict: 'hidden', missing: 'whatsapp' })
  assert.equal(screenAccess('conversaciones', viewer(false)).verdict, 'open')
})

test('lo primero que falta decide lo que se explica en Campañas y Plantillas', () => {
  assert.equal(screenAccess('campanas', viewer(false, NONE)).missing, 'whatsapp')
  assert.equal(screenAccess('campanas', viewer(false, { ...ALL, campaigns: false })).missing, 'campaigns')
  assert.equal(screenAccess('campanas', viewer(false)).missing, 'admin')
  assert.equal(screenAccess('campanas', viewer(true)).verdict, 'open')
  assert.equal(screenAccess('plantillas', viewer(true, NONE)).missing, 'whatsapp')
  assert.equal(screenAccess('plantillas', viewer(false)).missing, 'admin')
})

test('Litro: Reportes con candado, sin Equipo hoy ni Correo; Fórmulas solo con su módulo', () => {
  assert.equal(screenAccess('reportes', viewer(false, NONE, LITRO)).verdict, 'locked')
  assert.equal(screenAccess('equipoHoy', viewer(true, NONE, LITRO)).verdict, 'hidden')
  assert.equal(screenAccess('correo', viewer(true, NONE, LITRO)).verdict, 'hidden')
  assert.equal(screenAccess('formulas', viewer(true, NONE)).verdict, 'hidden')
  assert.equal(screenAccess('equipoHoy', viewer(true)).verdict, 'open')
  assert.equal(screenAccess('equipoHoy', viewer(false)).verdict, 'hidden')
})

test('lo que Cubeta agregaría a una tienda en Litro va con candado; Fórmulas no se ofrece', () => {
  const litro = { ...viewer(true, NONE, LITRO), locks: ['whatsapp', 'campaigns', 'salesTeam', 'reports', 'mail'] }
  for (const id of ['correo', 'conversaciones', 'campanas', 'plantillas', 'reportes']) assert.equal(screenAccess(id, litro).verdict, 'locked', id)
  assert.equal(screenAccess('formulas', litro).verdict, 'hidden')
  assert.equal(screenAccess('contactos', litro).verdict, 'open')
  // En Cubeta sin WhatsApp conectado no falta el plan: se ofrece conectarlo, como siempre
  assert.equal(screenAccess('conversaciones', { ...viewer(true, NONE), locks: [] }).verdict, 'offer')
  assert.equal(screenAccess('campanas', { ...viewer(true, NONE), locks: [] }).verdict, 'hidden')
})

test('sin tienda todavía, todo cuenta como incluido (el servidor decide)', () => {
  const v = viewerOf({ isAdmin: false, store: null })
  assert.equal(screenAccess('formulas', v).verdict, 'open')
  assert.equal(screenAccess('reportes', v).verdict, 'open')
  assert.equal(screenAccess('campanas', v).missing, 'admin')
})

test('la sesión da módulos, Reportes, equipo y Correo', () => {
  const v = viewerOf({ isAdmin: true, store: { modules: NONE, reports: true, salesTeam: false, mail: { section: false } } })
  assert.deepEqual(v, { isAdmin: true, modules: NONE, features: { reports: true, salesTeam: false, mail: false }, locks: [] })
  assert.equal(screenAccess('equipoHoy', v).missing, 'salesTeam')
})

test('Configuración: lo de la tienda es del administrador', () => {
  assert.equal(settingsTabOpen('perfil', viewer(false)), true)
  assert.equal(settingsTabOpen('catalogos', viewer(false)), true)
  for (const id of ['tienda', 'equipo', 'cotizaciones', 'whatsapp', 'plan']) {
    assert.equal(settingsTabOpen(id, viewer(false)), false, id)
    assert.equal(settingsTabOpen(id, viewer(true)), true, id)
  }
})

test('Observaciones: solo la ve quien opera la plataforma, aunque alguien sea administrador', () => {
  assert.equal(screenAccess('observaciones', viewer(true)).verdict, 'hidden')
  assert.equal(screenAccess('observaciones', { ...viewer(false), operator: true }).verdict, 'open')
  assert.equal(screenAccess('observaciones', viewerOf({ isAdmin: true, store: null })).verdict, 'hidden')
  assert.equal(screenAccess('observaciones', viewerOf({ operator: true, store: null })).verdict, 'open')
  // Leer, cambiar, ver fotos y mandar el correo piden ser operador en el servidor; enviar, no
  for (const file of ['route.ts', 'new/route.ts', '[id]/route.ts', '[id]/photos/[n]/route.ts', '[id]/email/route.ts']) {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/observations', file), 'utf8').replace(/\r\n/g, '\n')
    for (const fn of src.split(/export async function /).slice(1)) {
      const guard = file === 'route.ts' && fn.startsWith('POST') ? /^[^\n]*\n  const ctx = await requireStore\(\)\n  if \(ctx instanceof Response\) return ctx/ : /^[^\n]*\n  const user = await requireOperator\(\)\n  if \(user instanceof Response\) return user/
      assert.match(fn, guard, `${file}: ${fn.slice(0, 12)}`)
    }
  }
})

test('cada ruta lleva a su pantalla principal', () => {
  assert.equal(screenAt('/'), 'inicio')
  assert.equal(screenAt('/whatsapp'), 'conversaciones')
  assert.equal(screenAt('/reportes'), 'reportes')
  assert.equal(screenAt('/comercial'), 'hoy')
  assert.equal(screenAt('/otra'), null)
})

// El servidor exige lo suyo con requireStore({ admin, module, feature }) en cada
// ruta. Lo que exige la ruta de una pantalla tiene que estar entre lo que la
// pantalla pide: si no, el menú la mostraría y la ruta respondería 403.
const ROOT = path.join(__dirname, '..')
const ROUTES = {
  conversaciones: ['app/api/whatsapp/conversations/route.ts'],
  campanas: ['app/api/whatsapp/campaigns/audience/route.ts', 'app/api/whatsapp/campaigns/history/route.ts', 'app/api/whatsapp/campaigns/pending/route.ts'],
  plantillas: ['app/api/whatsapp/templates/manage/route.ts'],
  correo: ['lib/mail/server.ts'],
  reportes: ['app/api/data/reports/overview/route.ts', 'app/api/data/commercial/summary/route.ts'],
  equipoHoy: ['app/api/data/commercial/control/route.ts'],
  formulas: ['app/api/formulas/route.ts', 'app/api/formulas/[catalogId]/route.ts'],
}

function guardsOf(file) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8')
  const calls = [...src.matchAll(/requireStore\(\{([^}]*)\}\)/g)].map(m => m[1])
  assert.ok(calls.length, `${file}: sin requireStore`)
  return calls.map(body => [
    ...(/\badmin:\s*true\b/.test(body) ? ['admin'] : []),
    ...[...body.matchAll(/\b(?:module|feature):\s*'(\w+)'/g)].map(m => m[1]),
  ])
}

test('lo que exige la ruta de cada pantalla está entre lo que la pantalla pide', () => {
  for (const [screen, files] of Object.entries(ROUTES)) {
    const needs = new Set(SCREENS[screen].needs)
    let guarded = false
    for (const file of files) {
      for (const guard of guardsOf(file)) {
        for (const need of guard) assert.ok(needs.has(need), `${screen}: ${file} exige «${need}» y la pantalla no lo pide`)
        if (guard.some(n => n !== 'admin')) guarded = true
      }
    }
    assert.ok(guarded, `${screen}: ninguna de sus rutas exige un módulo o una función del plan`)
  }
})

test('toda pantalla que pide un módulo o una función del plan tiene sus rutas en esta prueba', () => {
  const gated = Object.entries(SCREENS).filter(([, s]) => s.needs.some(n => n !== 'admin' && n !== 'operator')).map(([id]) => id)
  assert.deepEqual(gated.sort(), Object.keys(ROUTES).sort())
})
