// El menú escondido y Correo en su propia ventana (lib/frameScript.ts, lib/mail/mailWindow.ts)
const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const { loadIsolated } = require('./register-typescript.cjs')
const { FRAME_SCRIPT } = require('../lib/frameScript.ts')

// ─── Antes de pintar ─────────────────────────────────────────────────────────

const storage = (init = {}) => {
  const m = new Map(Object.entries(init))
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }
}
/** Corre el script del <head> y dice qué anotó en <html>. */
function frame({ path = '/', name = '', local = {}, session = {} } = {}) {
  const attrs = {}
  const sessionStorage = storage(session)
  vm.runInNewContext(FRAME_SCRIPT, {
    window: { name }, location: { pathname: path }, localStorage: storage(local), sessionStorage,
    document: { documentElement: { setAttribute: (k, v) => { attrs[k] = v } } },
  })
  return { attrs, marked: sessionStorage.getItem('crm:correo:ventana') }
}

test('el menú sale escondido desde la primera pintada solo si así se dejó', () => {
  assert.deepEqual(frame().attrs, {})
  assert.deepEqual(frame({ local: { 'crm:menu:rail': '0' } }).attrs, {})
  assert.deepEqual(frame({ local: { 'crm:menu:rail': '1' } }).attrs, { 'data-menu': 'rail' })
})

test('la ventana de Correo se ve sola, también si el navegador le borró el nombre al conectar la cuenta', () => {
  const first = frame({ path: '/correo', name: 'matices-correo' })
  assert.deepEqual(first.attrs, { 'data-ventana': 'correo' })
  assert.equal(first.marked, '1')
  assert.deepEqual(frame({ path: '/correo', session: { 'crm:correo:ventana': '1' } }).attrs, { 'data-ventana': 'correo' })
  // Fuera de Correo (p. ej. iniciar sesión) es una pantalla normal, y las demás ventanas no cambian
  assert.deepEqual(frame({ path: '/login', name: 'matices-correo' }).attrs, {})
  assert.deepEqual(frame({ path: '/correo' }).attrs, {})
})

// ─── Las dos ventanas ────────────────────────────────────────────────────────

const ORIGIN = 'https://matices.test'
const tick = () => new Promise(r => setTimeout(r, 0))

/** Un navegador de mentira: ventanas con su propia copia de mailWindow.ts que se hablan por el mismo canal. */
function browser() {
  const buses = []
  let timers = []
  class Channel {
    constructor() { buses.push(this) }
    postMessage(data) { for (const b of buses) if (b !== this && !b.dead) b.onmessage?.({ data: structuredClone(data) }) }
  }
  function open({ opener = null, search = '', compose = {} } = {}) {
    const on = {}
    const log = { opened: [], drafts: [], went: [], notices: [], closed: false, becameMatices: false, focus: 0 }
    const c = { ids: [], blocked: false, ...compose }
    const target = {
      addEventListener: (t, f) => { (on[t] ??= new Set()).add(f) },
      removeEventListener: (t, f) => { on[t]?.delete(f) },
    }
    const fire = (t, e = {}) => { for (const f of [...(on[t] ?? [])]) f(e) }
    const win = {
      ...target, opener, location: { origin: ORIGIN, search, href: `${ORIGIN}/correo${search}` }, screenX: 0, screenY: 0, outerWidth: 1440, outerHeight: 900,
      get closed() { return log.closed }, focus: () => { log.focus++ },
      close: () => { if (!log.closed) { fire('pagehide'); log.closed = true; channel().dead = true } },
      postMessage: (data, origin) => { if (origin === ORIGIN) fire('message', { data: structuredClone(data), origin: ORIGIN }) },
      open: (url, name) => { log.opened.push([url, name]); return c.popup ?? null },
    }
    const at = buses.length
    const channel = () => buses[at] ?? {}
    let react
    const api = loadIsolated('lib/mail/mailWindow.ts', {
      mocks: {
        react: { useSyncExternalStore: (sub, get) => { react ??= sub(() => {}); return get() } },
        '../frameScript': { MAIL_WINDOW: 'matices-correo' },
        '../appFrame': { becomeMatices: () => { if (!log.closed) log.becameMatices = true } },
        './composeStore': {
          hasOpenCompose: () => c.ids.length > 0,
          openDraft: async id => { log.drafts.push(id) },
          packCompose: async () => { if (c.blocked) return null; const ids = c.ids; c.ids = []; return ids },
          showMailNotice: text => log.notices.push(text),
        },
      },
      globals: {
        window: win, document: { visibilityState: 'visible', ...target }, screen: { availWidth: 1470, availHeight: 900 }, BroadcastChannel: Channel,
        setTimeout: (f, ms) => { const t = { f, ms }; timers.push(t); return t }, clearTimeout: t => { timers = timers.filter(x => x !== t) },
      },
    })
    return { api, win, log, compose: c, fire, isOpen: () => api.useMailWindowOpen() }
  }
  return { open, wait: () => { const now = timers; timers = []; for (const t of now) t.f() } }
}

/** Matices con Correo ya en su ventana. */
async function poppedOut({ mainDrafts = [], mailDrafts = [] } = {}) {
  const b = browser()
  const main = b.open({ compose: { ids: mainDrafts } })
  assert.equal(main.isOpen(), false)
  main.api.onMailWindowRequest(href => main.log.went.push(href))
  const mail = b.open({ opener: main.win, search: '?f=sent', compose: { ids: mailDrafts } })
  main.compose.popup = mail.win
  main.api.openMailWindow('?f=sent')
  const shown = []
  mail.leave = mail.api.joinAsMailWindow(s => shown.push(s))
  await tick()
  return { b, main, mail, shown }
}

test('al abrirla, Matices se entera y lo que se estaba escribiendo se pasa a la ventana', async () => {
  const { main, mail } = await poppedOut({ mainDrafts: ['d1', 'd2'] })
  assert.deepEqual(main.log.opened, [['/correo?f=sent', 'matices-correo']])
  assert.equal(main.isOpen(), true)
  assert.deepEqual(mail.log.drafts, ['d1', 'd2'])
  assert.deepEqual(main.compose.ids, [])
})

test('si el navegador la bloquea, se dice y todo sigue igual', () => {
  const b = browser()
  const main = b.open({ compose: { ids: ['d1'] } })
  main.isOpen()
  main.api.openMailWindow('')
  assert.equal(main.log.notices.length, 1)
  assert.equal(main.isOpen(), false)
  assert.deepEqual(main.compose.ids, ['d1'])
})

test('otra ventana de Matices que se abre después también sabe que Correo está aparte', async () => {
  const { b } = await poppedOut()
  const second = b.open()
  second.isOpen()
  await tick()
  assert.equal(second.isOpen(), true)
})

test('al recargar la ventana de Correo no parpadea el aviso; al cerrarla, Correo regresa a su lugar', async () => {
  const { b, main, mail } = await poppedOut()
  mail.fire('pagehide')
  assert.equal(main.isOpen(), true)
  mail.fire('pageshow')
  b.wait()
  assert.equal(main.isOpen(), true)
  mail.win.close()
  b.wait()
  assert.equal(main.isOpen(), false)
})

test('«Verlo aquí»: se cierra la ventana y todo sigue donde iba, con sus borradores', async () => {
  const { main, mail } = await poppedOut({ mailDrafts: ['d9'] })
  assert.equal(await main.api.bringMailBack(), '?f=sent')
  await tick()
  assert.equal(mail.log.closed, true)
  assert.equal(main.isOpen(), false)
  assert.deepEqual(main.log.drafts, ['d9'])
})

test('«Verlo aquí» con algo sin guardar allá: la ventana se queda', async () => {
  const { main, mail } = await poppedOut()
  mail.compose.blocked = true
  assert.equal(await main.api.bringMailBack(), null)
  assert.equal(mail.log.closed, false)
  assert.equal(main.isOpen(), true)
})

test('«Regresar a Matices»: Correo se abre en la ventana de siempre, donde iba', async () => {
  const { main, mail } = await poppedOut({ mailDrafts: ['d9'] })
  await mail.api.returnToMatices()
  await tick()
  assert.equal(mail.log.closed, true)
  assert.equal(main.isOpen(), false)
  assert.deepEqual(main.log.went, ['/correo?f=sent'])
  assert.deepEqual(main.log.drafts, ['d9'])
})

test('«Regresar a Matices» sin otra ventana abierta: esta se vuelve Matices completo', async () => {
  const b = browser()
  const mail = b.open({ opener: null, compose: { ids: ['d9'] } })
  mail.api.joinAsMailWindow(() => {})
  await mail.api.returnToMatices()
  assert.equal(mail.log.becameMatices, true)
  assert.equal(mail.log.closed, false)
  assert.deepEqual(mail.compose.ids, ['d9'])
})

test('lo de otras secciones se abre en Matices; solo direcciones de la app y solo desde la ventana de Correo', async () => {
  const { main, mail } = await poppedOut()
  mail.api.goInMatices('/contactos?id=7')
  assert.deepEqual(main.log.went, ['/contactos?id=7'])
  assert.equal(main.log.focus, 1)
  for (const go of ['//malo.test', '/\\malo.test', 'https://malo.test', 'javascript:alert(1)']) mail.api.goInMatices(go)
  main.fire('message', { origin: 'https://malo.test', data: { from: 'matices-correo', go: '/contactos' } })
  main.fire('message', { origin: ORIGIN, data: { from: 'otra', go: '/contactos' } })
  assert.deepEqual(main.log.went, ['/contactos?id=7'])
})

test('un correo abierto desde la ficha de un cliente se muestra en la ventana; el que ya se veía allá no se repite', async () => {
  const { main, shown } = await poppedOut()
  main.api.showInMailWindow('?f=sent')
  assert.deepEqual(shown, [])
  main.api.showInMailWindow('?t=abc')
  assert.deepEqual(shown, ['?t=abc'])
})

test('al cerrar sesión no espera nada si Correo no está aparte', async () => {
  assert.equal(await browser().open().api.closeMailWindow(), null)
})
