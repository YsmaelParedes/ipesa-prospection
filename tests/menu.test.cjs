require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { menuFor, menuPages, pageAt, groupOf, pageHref } = require('../lib/menu.ts')
const { planLocks } = require('../lib/upgrade.ts')

const ALL = { whatsapp: true, campaigns: true, formulas: true }
const NONE = { whatsapp: false, campaigns: false, formulas: false }
const ADMIN = { isAdmin: true, modules: ALL, reports: true }
const SELLER = { isAdmin: false, modules: ALL, reports: true }

/** El menú como texto: «Grupo: pantallas» o la pantalla suelta (* = candado, --- = línea). */
const outline = access => menuFor(access).map(e => e.kind === 'divider' ? '---' : e.kind === 'page'
  ? e.page.label + (e.page.locked ? '*' : '')
  : `${e.label}: ${e.pages.map(p => p.label + (p.locked ? '*' : '')).join(', ')}`)
const LOOSE = ['Inicio', 'Agenda', 'Contactos', '---']
const SALES = ['Sistema Comercial: Hoy, Cartera, Oportunidades', 'Ventas: Cotizaciones, Productos']

test('administrador con todos los módulos: lo suelto arriba, los grupos y al final Fórmulas', () => {
  assert.deepEqual(outline(ADMIN), [
    ...LOOSE, 'WhatsApp: Conversaciones, Campañas, Plantillas', ...SALES, 'Reportes', '---', 'Fórmulas',
  ])
})

test('vendedor: sin Campañas, así que WhatsApp no se despliega; Reportes es una sola entrada', () => {
  assert.deepEqual(outline(SELLER), [...LOOSE, 'WhatsApp', ...SALES, 'Reportes', '---', 'Fórmulas'])
})

test('Litro: todas las secciones, con candado las de Cubeta, y sin Fórmulas no queda línea al final', () => {
  const litro = pilot => ({ isAdmin: true, modules: NONE, reports: false, locks: planLocks({ plan: 'litro', mail_pilot: pilot }) })
  assert.deepEqual(outline(litro(true)), [
    ...LOOSE, 'Correo*', 'WhatsApp: Conversaciones*, Campañas*, Plantillas*', ...SALES, 'Reportes*',
  ])
  // Correo todavía no es para todas las tiendas: no se promete si al pagar Cubeta no lo tendrían
  assert.equal(outline(litro(false)).some(l => l.startsWith('Correo')), false)
  assert.deepEqual([planLocks({ plan: 'cubeta' }), planLocks({ plan: 'interno', mail_pilot: true })], [[], []])
})

test('Cubeta sin WhatsApp conectado: se le ofrece al administrador, sin candados', () => {
  assert.deepEqual(outline({ isAdmin: true, modules: NONE, reports: true, locks: [] }), [...LOOSE, 'WhatsApp', ...SALES, 'Reportes'])
  // Sin WhatsApp, el vendedor no lo ve
  assert.equal(outline({ isAdmin: false, modules: NONE, reports: true }).includes('WhatsApp'), false)
})

test('campañas piden el módulo y que WhatsApp esté activo', () => {
  assert.equal(outline({ ...ADMIN, modules: { ...ALL, whatsapp: false } })[4], 'WhatsApp')
  // Sin campañas, el administrador sigue teniendo sus plantillas (para el chat)
  assert.equal(outline({ ...ADMIN, modules: { ...ALL, campaigns: false } })[4], 'WhatsApp: Conversaciones, Plantillas')
})

test('una sola pantalla con cada nombre', () => {
  const names = menuPages(menuFor(ADMIN)).map(p => p.label)
  assert.equal(new Set(names).size, names.length)
})

test('en qué pantalla está según la dirección', () => {
  const at = (path, tab = null, access = ADMIN) => pageAt(menuFor(access), path, tab)?.id ?? null
  assert.equal(at('/'), 'inicio')
  assert.equal(at('/comercial'), 'hoy')
  assert.equal(at('/comercial', 'cartera'), 'cartera')
  assert.equal(at('/comercial', 'oportunidades'), 'oportunidades')
  // Nombres de antes: se quedan en la principal mientras la página redirige
  assert.equal(at('/comercial', 'acumulado'), 'hoy')
  assert.equal(at('/campanas'), 'campanas')
  // Los resultados se abren dentro de Campañas (?c=); el ?tab=resultados de antes queda en Campañas
  assert.equal(at('/campanas', 'resultados'), 'campanas')
  // La portada y cada reporte (?tab=) son la misma entrada
  assert.equal(at('/reportes'), 'reportes')
  assert.equal(at('/reportes', 'desempeno', SELLER), 'reportes')
  // La ficha de un producto y el editor de una cotización cuentan como su sección
  assert.equal(at('/productos/123'), 'productos')
  assert.equal(at('/cotizaciones/123'), 'cotizaciones')
  // ?tab= de Configuración no es del menú
  assert.equal(at('/configuracion', 'equipo'), 'configuracion')
  assert.equal(at('/campanas', null, SELLER), null)
  assert.equal(at('/otra'), null)
})

test('el grupo de la pantalla actual', () => {
  const entries = menuFor(ADMIN)
  assert.equal(groupOf(entries, pageAt(entries, '/comercial', 'cartera')), 'comercial')
  assert.equal(groupOf(entries, pageAt(entries, '/whatsapp', null)), 'whatsapp')
  assert.equal(groupOf(entries, pageAt(entries, '/', null)), null)
  assert.equal(groupOf(entries, null), null)
  const seller = menuFor(SELLER)
  assert.equal(groupOf(seller, pageAt(seller, '/whatsapp', null)), null)
})

test('título: la subsección y, debajo, su grupo', () => {
  const entries = menuFor(ADMIN)
  const p = pageAt(entries, '/comercial', 'cartera')
  assert.deepEqual([p.title, p.subtitle], ['Cartera', 'Sistema Comercial'])
  const wa = pageAt(menuFor(SELLER), '/whatsapp', null)
  assert.deepEqual([wa.title, wa.subtitle], ['WhatsApp', 'Conversaciones con tus clientes'])
})

test('direcciones: la principal sin ?tab=; al volver a la portada de Reportes se conserva el periodo', () => {
  const entries = menuFor(ADMIN)
  const get = id => menuPages(entries).find(p => p.id === id)
  assert.equal(pageHref(get('hoy')), '/comercial')
  assert.equal(pageHref(get('cartera')), '/comercial?tab=cartera')
  assert.equal(pageHref(get('campanas')), '/campanas')
  const inReports = { pathname: '/reportes', search: new URLSearchParams('tab=desempeno&period=year&zone=Centro') }
  assert.equal(pageHref(get('reportes'), inReports), '/reportes?period=year&zone=Centro')
  // Desde otra sección, sus parámetros no se llevan
  assert.equal(pageHref(get('reportes'), { pathname: '/comercial', search: new URLSearchParams('tab=cartera&id=1') }), '/reportes')
  assert.equal(pageHref(get('cartera'), inReports), '/comercial?tab=cartera')
})
