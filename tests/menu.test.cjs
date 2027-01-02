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
// Lo de todos los días va arriba y siempre igual; los grupos cambian con el plan y el rol
const TOP = ['Inicio', '---', 'Contactos', 'Oportunidades', 'Cotizaciones', 'Productos', 'Sistema Comercial: Hoy, Agenda']

test('administrador con todo: primero los registros y después los grupos', () => {
  assert.deepEqual(outline({ ...ADMIN, mail: true }), [
    ...TOP, 'Mensajes: WhatsApp, Correo', 'Marketing: Campañas, Plantillas', 'Tienda: Reportes, Fórmulas',
  ])
})

test('vendedor: sin Campañas ni Plantillas, así que Marketing no sale', () => {
  assert.deepEqual(outline(SELLER), [...TOP, 'Mensajes: WhatsApp', 'Tienda: Reportes, Fórmulas'])
})

test('Litro: todas las secciones, con candado las de Cubeta', () => {
  const litro = pilot => ({ isAdmin: true, modules: NONE, reports: false, locks: planLocks({ plan: 'litro', mail_pilot: pilot }) })
  // Correo ya es para todas las tiendas con Cubeta: igual estén marcadas o no
  for (const pilot of [true, false]) {
    assert.deepEqual(outline(litro(pilot)), [
      ...TOP, 'Mensajes: WhatsApp*, Correo*', 'Marketing: Campañas*, Plantillas*', 'Tienda: Reportes*',
    ])
  }
  assert.deepEqual([planLocks({ plan: 'cubeta' }), planLocks({ plan: 'interno', mail_pilot: true })], [[], []])
})

test('Cubeta sin WhatsApp conectado: se le ofrece al administrador, sin candados', () => {
  assert.deepEqual(outline({ isAdmin: true, modules: NONE, reports: true, locks: [] }), [...TOP, 'Mensajes: WhatsApp', 'Tienda: Reportes'])
  // Sin WhatsApp ni Correo, el vendedor no ve Mensajes
  assert.deepEqual(outline({ isAdmin: false, modules: NONE, reports: true }), [...TOP, 'Tienda: Reportes'])
})

test('campañas piden el módulo y que WhatsApp esté activo', () => {
  const marketing = access => outline(access).find(x => x.startsWith('Marketing'))
  assert.equal(marketing({ ...ADMIN, modules: { ...ALL, whatsapp: false } }), undefined)
  // Sin campañas, el administrador sigue teniendo sus plantillas (para el chat)
  assert.equal(marketing({ ...ADMIN, modules: { ...ALL, campaigns: false } }), 'Marketing: Plantillas')
})

test('quien opera la plataforma ve Observaciones al final, aparte; nadie más', () => {
  assert.deepEqual(outline({ ...SELLER, operator: true }).slice(-2), ['---', 'Observaciones'])
  assert.ok(!outline({ ...ADMIN, mail: true }).includes('Observaciones'))
  const entries = menuFor({ ...ADMIN, operator: true })
  assert.equal(pageAt(entries, '/observaciones', null).id, 'observaciones')
  assert.equal(pageAt(menuFor(ADMIN), '/observaciones', null), null)
})

test('una sola pantalla con cada nombre', () => {
  const names = menuPages(menuFor(ADMIN)).map(p => p.label)
  assert.equal(new Set(names).size, names.length)
})

test('en qué pantalla está según la dirección', () => {
  const at = (path, tab = null, access = ADMIN) => pageAt(menuFor(access), path, tab)?.id ?? null
  assert.equal(at('/'), 'inicio')
  assert.equal(at('/comercial'), 'hoy')
  assert.equal(at('/comercial', 'oportunidades'), 'oportunidades')
  // Nombres de antes: se quedan en la principal mientras la página redirige
  assert.equal(at('/comercial', 'acumulado'), 'hoy')
  assert.equal(at('/comercial', 'cartera'), 'hoy')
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
  assert.equal(groupOf(entries, pageAt(entries, '/comercial', null)), 'comercial')
  assert.equal(groupOf(entries, pageAt(entries, '/recordatorios', null)), 'comercial')
  assert.equal(groupOf(entries, pageAt(entries, '/whatsapp', null)), 'mensajes')
  assert.equal(groupOf(entries, pageAt(entries, '/campanas', null)), 'marketing')
  // Lo suelto no es de ningún grupo, aunque comparta ruta con Hoy
  assert.equal(groupOf(entries, pageAt(entries, '/comercial', 'oportunidades')), null)
  assert.equal(groupOf(entries, pageAt(entries, '/', null)), null)
  assert.equal(groupOf(entries, null), null)
})

test('título de la pantalla: el mismo nombre que en el menú', () => {
  const entries = menuFor(ADMIN)
  assert.equal(pageAt(entries, '/comercial', 'oportunidades').label, 'Oportunidades')
  assert.equal(pageAt(entries, '/whatsapp', null).label, 'WhatsApp')
  assert.equal(pageAt(entries, '/configuracion', 'equipo').label, 'Configuración')
})

test('direcciones: la principal sin ?tab=; al volver a la portada de Reportes se conserva el periodo', () => {
  const entries = menuFor(ADMIN)
  const get = id => menuPages(entries).find(p => p.id === id)
  assert.equal(pageHref(get('hoy')), '/comercial')
  assert.equal(pageHref(get('oportunidades')), '/comercial?tab=oportunidades')
  assert.equal(pageHref(get('campanas')), '/campanas')
  const inReports = { pathname: '/reportes', search: new URLSearchParams('tab=desempeno&period=year&zone=Centro') }
  assert.equal(pageHref(get('reportes'), inReports), '/reportes?period=year&zone=Centro')
  // Desde otra sección, sus parámetros no se llevan
  assert.equal(pageHref(get('reportes'), { pathname: '/comercial', search: new URLSearchParams('tab=oportunidades&id=1') }), '/reportes')
  assert.equal(pageHref(get('oportunidades'), inReports), '/comercial?tab=oportunidades')
})
