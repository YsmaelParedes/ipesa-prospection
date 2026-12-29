const { loadIsolated } = require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { buildSearch, parseSearch, EMPTY_SEARCH } = require('../lib/mail/search.ts')
const { buildMime, parseAddressList, encodeHeader, textToHtml, escapeHtml } = require('../lib/mail/mime.ts')
const {
  replyRecipients, prefixSubject, withSignature, snoozeOptions, scheduleOptions, laterHint, parseTyped, dateGroup, labelTone,
} = require('../lib/mail/client.ts')
const { parseLater } = require('../lib/mail/later.ts')
const { zonedDayBoundary, dayOf } = require('../lib/mail/dates.ts')
const { parseCompose, parseAction, isProviderId } = require('../lib/mail/validate.ts')
const { mailAccess, quotesNeedAccount } = require('../lib/mailAccess.ts')
const { menuFor, menuPages, pageAt } = require('../lib/menu.ts')
const { changelogFor } = require('../lib/changelog.ts')
const { LABEL_COLORS } = require('../lib/mail/types.ts')

const ME = 'yo@tienda.mx'
const msg = (over = {}) => ({
  id: 'm1', from: { name: 'Ana', email: 'ana@cliente.mx' }, to: [{ name: 'Yo', email: ME }], cc: [], replyTo: [],
  subject: 'Cotización', date: '2026-12-01T10:00:00Z', snippet: '', unread: false, starred: false, draft: false, attachments: [], ...over,
})

// ─── Quién y en qué plan ─────────────────────────────────────────────────────

test('Correo en todas las tiendas con Cubeta (o Interno); Gmail, solo en las marcadas', () => {
  assert.deepEqual(mailAccess({ plan: 'cubeta', mail_pilot: true }), { section: true, google: true, microsoft: true })
  assert.deepEqual(mailAccess({ plan: 'interno', mail_pilot: true }), { section: true, google: true, microsoft: true })
  assert.deepEqual(mailAccess({ plan: 'cubeta', mail_pilot: false }), { section: true, google: false, microsoft: true })
  assert.deepEqual(mailAccess({ plan: 'cubeta' }), { section: true, google: false, microsoft: true })
  assert.deepEqual(mailAccess({ plan: 'litro', mail_pilot: false }), { section: false, google: false, microsoft: false })
  assert.deepEqual(mailAccess({ plan: 'litro', mail_pilot: true }), { section: false, google: false, microsoft: false })
})

test('cotizaciones por correo: se exige la cuenta solo donde cualquiera puede conectar la suya', () => {
  // IPESA y Prueba, con Gmail y Outlook: siempre de su cuenta
  assert.equal(quotesNeedAccount(mailAccess({ plan: 'cubeta', mail_pilot: true })), true)
  // Las demás, sin Gmail todavía: quien no conectó cuenta las manda desde Matices
  assert.equal(quotesNeedAccount(mailAccess({ plan: 'cubeta', mail_pilot: false })), false)
  // Litro, sin Correo: siempre desde Matices
  assert.equal(quotesNeedAccount(mailAccess({ plan: 'litro', mail_pilot: true })), false)
})

test('de dónde sale una cotización por correo: la cuenta conectada, o Matices si la tienda aún no puede usar Gmail', async () => {
  const from = async (store, account) => {
    const { quoteFromAccount } = loadIsolated('lib/mail/server.ts', {
      mocks: {
        'next/server': { NextResponse: {} }, '../storeContext': {}, './gmail': {}, './http': {}, './outlook': {}, '../rateLimit': {},
        '../mailAccess': require('../lib/mailAccess.ts'),
        './account': { getMailAccount: async () => account },
      },
    })
    return quoteFromAccount({ uid: 'u1', plan: store.plan, store })
  }
  const nueva = { plan: 'cubeta', mail_pilot: false }, piloto = { plan: 'cubeta', mail_pilot: true }
  assert.equal(await from(nueva, null), false, 'sin cuenta: desde Matices')
  assert.equal(await from(nueva, { provider: 'microsoft' }), true, 'con Outlook: desde su cuenta')
  assert.equal(await from(nueva, { provider: 'google' }), false, 'Gmail conectado en otra tienda: aquí no sirve')
  assert.equal(await from(piloto, null), true, 'con Gmail abierto: de su cuenta (si falta, se le pide)')
  assert.equal(await from({ plan: 'litro', mail_pilot: true }, { provider: 'microsoft' }), false, 'Litro: desde Matices')
})

test('menú: Correo junto a WhatsApp, en Mensajes, solo si la tienda lo tiene', () => {
  const ALL = { whatsapp: true, campaigns: true, formulas: true }
  const messages = access => menuFor(access).find(e => e.kind === 'group' && e.id === 'mensajes').pages.map(p => p.id)
  assert.equal(menuPages(menuFor({ isAdmin: true, modules: ALL, reports: true })).some(p => p.id === 'correo'), false)
  // Igual para vendedores y administradores
  for (const isAdmin of [false, true]) {
    assert.deepEqual(messages({ isAdmin, modules: ALL, reports: true, mail: true }), ['conversaciones', 'correo'])
  }
  assert.equal(pageAt(menuFor({ isAdmin: false, modules: ALL, reports: true, mail: true }), '/correo', null).id, 'correo')
})

test('Novedades de Correo solo para las tiendas que lo tienen', () => {
  const has = mods => changelogFor(mods).some(e => e.version === '1.88.0')
  assert.equal(has({ whatsapp: true, campaigns: true, formulas: true }), false)
  assert.equal(has({ whatsapp: true, campaigns: true, formulas: true, mail: true }), true)
})

// ─── Búsqueda avanzada ───────────────────────────────────────────────────────

test('búsqueda avanzada en Gmail: from, to, subject, -palabra, adjuntos y fechas (hasta incluye el día)', () => {
  const q = buildSearch({ ...EMPTY_SEARCH, from: 'ana@x.mx', subject: 'pintura vinílica', without: 'spam promo', attachment: true, after: '2026-12-01', before: '2026-12-07' }, 'google')
  assert.equal(q, 'from:ana@x.mx subject:"pintura vinílica" -spam -promo has:attachment after:2026/12/01 before:2026/12/08')
  const back = parseSearch(q)
  assert.equal(back.from, 'ana@x.mx')
  assert.equal(back.subject, 'pintura vinílica')
  assert.equal(back.without, 'spam promo')
  assert.equal(back.attachment, true)
  assert.equal(back.after, '2026-12-01')
  assert.equal(back.before, '2026-12-07')
})

test('búsqueda avanzada en Outlook: KQL con NOT, hasattachments y received', () => {
  const q = buildSearch({ ...EMPTY_SEARCH, to: 'Juan Pérez', words: 'cubeta', without: 'muestra', attachment: true, after: '2026-11-01' }, 'microsoft')
  assert.equal(q, 'to:"Juan Pérez" cubeta NOT muestra hasattachments:true received>=2026-11-01')
  const back = parseSearch(q)
  assert.equal(back.to, 'Juan Pérez')
  assert.equal(back.words, 'cubeta')
  assert.equal(back.without, 'muestra')
  assert.equal(back.after, '2026-11-01')
})

test('búsqueda: las comillas y paréntesis que escriben no rompen la consulta', () => {
  assert.equal(buildSearch({ ...EMPTY_SEARCH, from: '"ana" (x)' }, 'google'), 'from:"ana x"')
  assert.equal(buildSearch(EMPTY_SEARCH, 'google'), '')
})

// ─── Responder ───────────────────────────────────────────────────────────────

test('responder: a quien escribió (o a su Responder a:); responder a todos sin mí', () => {
  assert.deepEqual(replyRecipients(msg(), 'reply', ME).to.map(a => a.email), ['ana@cliente.mx'])
  assert.deepEqual(replyRecipients(msg({ replyTo: [{ name: 'Ventas', email: 'ventas@cliente.mx' }] }), 'reply', ME).to.map(a => a.email), ['ventas@cliente.mx'])
  const all = replyRecipients(msg({ to: [{ name: 'Yo', email: ME }, { name: 'Luis', email: 'luis@cliente.mx' }], cc: [{ name: 'Eva', email: 'eva@cliente.mx' }] }), 'replyAll', ME)
  assert.deepEqual(all.to.map(a => a.email), ['ana@cliente.mx', 'luis@cliente.mx'])
  assert.deepEqual(all.cc.map(a => a.email), ['eva@cliente.mx'])
  // Un correo mío: la respuesta va a sus destinatarios
  assert.deepEqual(replyRecipients(msg({ from: { name: 'Yo', email: ME }, to: [{ name: 'Ana', email: 'ana@cliente.mx' }] }), 'reply', ME).to.map(a => a.email), ['ana@cliente.mx'])
  assert.deepEqual(replyRecipients(msg(), 'forward', ME), { to: [], cc: [] })
})

test('asunto: Re:/Fwd: en Gmail y RE:/RV: en Outlook, sin repetirlos', () => {
  assert.equal(prefixSubject('Cotización', 'reply', 'google'), 'Re: Cotización')
  assert.equal(prefixSubject('Re: Cotización', 'replyAll', 'google'), 'Re: Cotización')
  assert.equal(prefixSubject('Cotización', 'forward', 'google'), 'Fwd: Cotización')
  assert.equal(prefixSubject('Cotización', 'reply', 'microsoft'), 'RE: Cotización')
  assert.equal(prefixSubject('RV: Cotización', 'forward', 'microsoft'), 'RV: Cotización')
  assert.equal(prefixSubject('Hola', 'new', 'google'), 'Hola')
})

test('firma: va después de dos líneas y «--»; sin firma, nada', () => {
  assert.equal(withSignature('Ana\nVentas'), '\n\n--\nAna\nVentas')
  assert.equal(withSignature('   '), '')
})

test('direcciones escritas a mano: con nombre, sin nombre y las que no son correo se ignoran', () => {
  assert.deepEqual(parseTyped('Ana López <ANA@x.mx>, juan@y.com; no-es-correo'), [
    { name: 'Ana López', email: 'ana@x.mx' }, { name: 'juan@y.com', email: 'juan@y.com' },
  ])
})

// ─── MIME (Gmail) ────────────────────────────────────────────────────────────

test('MIME: encabezados codificados, sin saltos inyectados, y adjuntos en multipart/mixed', () => {
  const raw = buildMime({
    from: { name: 'Pinturas Peña', email: ME }, to: [{ name: 'Ana', email: 'ana@x.mx' }], cc: [], bcc: [{ name: '', email: 'oculto@x.mx' }],
    subject: 'Cotización ñ\r\nBcc: intruso@x.mx', text: 'Hola', html: '<p>Hola</p>',
    attachments: [{ name: 'cotización.pdf', mime: 'application/pdf', data: Buffer.from('%PDF-1.4') }],
  }).toString('utf8')
  const head = raw.split('\r\n\r\n')[0]
  assert.match(head, /^Subject: =\?UTF-8\?B\?/m)
  assert.doesNotMatch(head, /^Bcc: intruso/m)
  assert.match(head, /^Bcc: oculto@x\.mx/m)
  assert.match(head, /Content-Type: multipart\/mixed/)
  assert.match(raw, /Content-Type: application\/pdf; name=/)
  assert.equal(encodeHeader('Hola'), 'Hola')
})

test('direcciones de un encabezado: comas dentro de comillas y nombres codificados', () => {
  assert.deepEqual(parseAddressList('"Pérez, Juan" <j@y.mx>, otra@z.com').map(a => a.email), ['j@y.mx', 'otra@z.com'])
  assert.equal(parseAddressList('"Pérez, Juan" <j@y.mx>')[0].name, 'Pérez, Juan')
})

test('texto a HTML: se escapa lo que podría ser código', () => {
  assert.equal(escapeHtml('<script>"x"&</script>'), '&lt;script&gt;&quot;x&quot;&amp;&lt;/script&gt;')
  assert.doesNotMatch(textToHtml('<img src=x onerror=alert(1)>'), /<img/)
})

// ─── Revisar lo que manda el navegador ───────────────────────────────────────

test('redactar: destinatarios válidos, sin repetir, y al enviar al menos uno', () => {
  const ok = parseCompose({ mode: 'new', to: [{ name: 'Ana', email: 'ANA@x.mx' }, { email: 'ana@x.mx' }], subject: 'Hola\nBcc: x@y.z', text: 'Hola' }, 'google', { sending: true })
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.value.to.map(a => a.email), ['ana@x.mx'])
  assert.equal(ok.value.subject, 'Hola Bcc: x@y.z')
  assert.equal(parseCompose({ mode: 'new', to: [] }, 'google', { sending: true }).ok, false)
  assert.equal(parseCompose({ mode: 'new', to: [] }, 'google', { sending: false }).ok, true)
  assert.equal(parseCompose({ mode: 'reply', to: [{ email: 'a@b.mx' }] }, 'google', { sending: true }).ok, false)
  assert.equal(parseCompose({ mode: 'new', to: [{ email: 'no es correo' }] }, 'google', { sending: true }).ok, false)
  assert.equal(parseCompose({ mode: 'new', to: [{ email: 'a@b.mx' }], attachments: [{ path: 'x', name: 'a.pdf', size: 30 * 1024 * 1024 }] }, 'google', { sending: true }).ok, false)
})

test('acciones: solo las conocidas y hasta 100 ids válidos', () => {
  assert.equal(parseAction({ action: 'archive', ids: ['abc', 'abc'] }).value.ids.length, 1)
  assert.equal(parseAction({ action: 'borrar-todo', ids: ['abc'] }).ok, false)
  assert.equal(parseAction({ action: 'read', ids: ['../x'] }).ok, false)
  assert.equal(parseAction({ action: 'read', ids: Array.from({ length: 101 }, (_, i) => `a${i}`) }).ok, false)
  assert.equal(isProviderId('AAMkAGI2=+/-_'), true)
  assert.equal(isProviderId('a b'), false)
})

// ─── Programar y posponer ────────────────────────────────────────────────────

test('programar o posponer: al menos un minuto adelante y a lo más un año', () => {
  const now = Date.parse('2026-12-08T12:00:00Z')
  assert.equal(parseLater('2026-12-08T12:00:30Z', now), null)
  assert.equal(parseLater('2026-12-08T12:05:00Z', now).toISOString(), '2026-12-08T12:05:00.000Z')
  assert.equal(parseLater('2028-01-01T00:00:00Z', now), null)
  assert.equal(parseLater('mañana', now), null)
  assert.equal(parseLater(123, now), null)
})

test('opciones de posponer: más tarde hoy solo antes de las 6 pm; fin de semana solo entre semana', () => {
  const tue = new Date(2026, 11, 8, 10, 15)
  const opts = snoozeOptions(tue)
  assert.deepEqual(opts.map(o => o.label), ['Más tarde hoy', 'Mañana', 'Este fin de semana', 'La próxima semana'])
  assert.equal(opts[0].at.getHours(), 13)
  assert.equal(opts[1].at.getDate(), 9)
  assert.equal(opts[2].at.getDay(), 6)
  assert.equal(opts[3].at.getDay(), 1)
  const satNight = snoozeOptions(new Date(2026, 11, 12, 20, 0))
  assert.deepEqual(satNight.map(o => o.label), ['Mañana', 'La próxima semana'])
  for (const o of [...opts, ...satNight]) assert.ok(o.at > tue)
})

test('opciones de programar: mañana 8:00 y 13:00, y el lunes si mañana no es lunes', () => {
  const opts = scheduleOptions(new Date(2026, 11, 8, 18, 0))
  assert.deepEqual(opts.map(o => [o.at.getDate(), o.at.getHours()]), [[9, 8], [9, 13], [14, 8]])
  assert.equal(scheduleOptions(new Date(2026, 11, 13, 9, 0)).length, 2)
  assert.equal(laterHint(new Date(2026, 11, 9, 8, 0), new Date(2026, 11, 8, 9, 0)), 'mañana 08:00')
})

test('respuesta automática: el día empieza y termina en la hora de la tienda', () => {
  assert.equal(zonedDayBoundary('2026-12-24', 'America/Mexico_City').toISOString(), '2026-12-24T06:00:00.000Z')
  assert.equal(zonedDayBoundary('2026-12-24', 'America/Mexico_City', true).toISOString(), '2026-12-25T05:59:59.000Z')
  assert.equal(dayOf(new Date('2026-12-25T05:00:00Z'), 'America/Mexico_City'), '2026-12-24')
})

// ─── Mostrar ─────────────────────────────────────────────────────────────────

test('grupos de fecha como Outlook', () => {
  const now = new Date(2026, 11, 10, 12, 0) // jueves
  assert.equal(dateGroup(new Date(2026, 11, 10, 8).toISOString(), now), 'Hoy')
  assert.equal(dateGroup(new Date(2026, 11, 9, 8).toISOString(), now), 'Ayer')
  assert.equal(dateGroup(new Date(2026, 11, 7, 8).toISOString(), now), 'Esta semana')
  assert.equal(dateGroup(new Date(2026, 11, 2, 8).toISOString(), now), 'Semana pasada')
  assert.equal(dateGroup(new Date(2026, 10, 2, 8).toISOString(), now), 'Anteriores')
})

test('el color de una etiqueta es estable y de la paleta', () => {
  assert.deepEqual(labelTone('Clientes'), labelTone('Clientes'))
  assert.ok(LABEL_COLORS.some(c => c === labelTone('Proveedores')))
})

// ─── Avisos de correo nuevo ──────────────────────────────────────────────────

test('Outlook: un correo sin leer se avisa una sola vez, aunque Microsoft no mande las fracciones de segundo', async () => {
  // Como Microsoft Graph: filtra con la hora completa, pero la devuelve cortada al segundo
  const inbox = [{ id: 'epic', at: '2026-12-29T19:30:15.480Z' }]
  const http = {
    ...require('../lib/mail/http.ts'),
    providerJson: async (_account, url) => {
      const [, op, since] = /receivedDateTime (g[te]) (\S+)/.exec(new URL(url).searchParams.get('$filter'))
      const at = m => Date.parse(m.at)
      return {
        value: inbox.filter(m => op === 'gt' ? at(m) > Date.parse(since) : at(m) >= Date.parse(since)).sort((a, b) => at(b) - at(a))
          .map(m => ({ id: m.id, subject: m.id, from: { emailAddress: { address: 'a@b.mx' } }, receivedDateTime: `${m.at.slice(0, 19)}Z` })),
      }
    },
  }
  const real = require.resolve('../lib/mail/http.ts'), saved = require.cache[real].exports
  delete require.cache[require.resolve('../lib/mail/outlook.ts')]
  require.cache[real].exports = http
  try {
    const { OutlookClient } = require('../lib/mail/outlook.ts')
    const client = new OutlookClient({ tabs: '', email: ME, name: '' })
    let cursor = '2026-12-29T19:00:00.250Z'
    const check = async () => { const r = await client.newMail(cursor); cursor = r.cursor; return r.items.map(m => m.id) }
    assert.deepEqual(await check(), ['epic'])   // a las 2
    assert.deepEqual(await check(), [])         // a las 3
    assert.deepEqual(await check(), [])         // a las 4: la hora guardada no se recorre sola
    inbox.push({ id: 'otro', at: '2026-12-29T19:30:16.010Z' })
    assert.deepEqual(await check(), ['otro'])
  } finally {
    require.cache[real].exports = saved
    delete require.cache[require.resolve('../lib/mail/outlook.ts')]
  }
})
