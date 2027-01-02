// Observaciones de los clientes sin base: lo que se acepta de la ventana, el
// equipo y la pantalla en corto, el aviso, el correo «Ya quedó» y el borrado
// de las fotos a los 90 días.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { loadIsolated } = require('./register-typescript.cjs')
const shared = require('../lib/observations.ts')
const { deviceLabel, screenLabel, screenOf } = shared

const ID = '00000000-0000-4000-8000-000000000001'
const JPG = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3])

/** Base de mentira: anota lo que se le pide y contesta con `rows`. */
function fakeDb({ rows = [], failInsert = false, failRemove = false } = {}) {
  const log = { inserted: [], updated: [], uploaded: [], removed: [], filters: [] }
  const chain = result => new Proxy(() => {}, {
    get: (_, k) => k === 'then' ? (ok, no) => Promise.resolve(result).then(ok, no) : (...args) => { log.filters.push([k, ...args]); return chain(result) },
  })
  return { log, db: {
    from: () => ({
      select: () => chain({ data: rows, error: null }),
      insert: async row => { if (failInsert) return { error: new Error('sin base') }; log.inserted.push(row); return { error: null } },
      update: change => { log.updated.push(change); return chain({ data: rows, error: null }) },
    }),
    storage: { from: folder => ({
      upload: async (path, body, opts) => { log.uploaded.push([folder, path, opts.contentType]); return { error: null } },
      remove: async paths => { if (failRemove) return { error: new Error('sin almacén') }; log.removed.push(...paths); return { error: null } },
    }) },
  } }
}
function load(db = fakeDb().db) {
  return loadIsolated('lib/observationsServer.ts', {
    mocks: {
      'node:crypto': require('node:crypto'),
      './brand': require('../lib/brand.ts'), './emailLayout': require('../lib/emailLayout.ts'), './email': require('../lib/email.ts'),
      './observations': shared, './stores': require('../lib/stores.ts'), './whatsappFiles': require('../lib/whatsappFiles.ts'),
      './storeContext': { getDb: () => db },
      './validation': { isUUID: v => typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v) },
    },
    globals: { Date, Math, Number, String, Array, Object, Error, JSON, Promise, Intl, File, FormData, Uint8Array },
  })
}
function form(fields = {}, photos = []) {
  const f = new FormData()
  for (const [k, v] of Object.entries({ id: ID, kind: 'falla', body: 'No me deja guardar', screen: '/contactos', device: 'Windows, Chrome · 1440 × 900', version: '2.12.0', ...fields })) f.set(k, v)
  for (const p of photos) f.append('photo', new File([p], 'foto.jpg', { type: 'image/jpeg' }))
  return f
}

test('acepta lo que manda la ventana y limpia lo que no debe guardarse', async () => {
  const { readObservation } = load()
  const ok = await readObservation(form({ body: '  Uno\r\nDos  ', screen: '/comercial?tab=oportunidades' }, [JPG, JPG]))
  assert.equal(ok.ok, true)
  assert.equal(ok.input.body, 'Uno\nDos')
  assert.equal(ok.input.screen, '/comercial?tab=oportunidades')
  assert.equal(ok.input.photos.length, 2)
  // Una dirección con una búsqueda o una versión inventada se guardan vacías, no tiran el envío
  const odd = await readObservation(form({ screen: '/contactos?q=Juan', version: 'x', device: 'a\nb' }))
  assert.deepEqual([odd.input.screen, odd.input.version, odd.input.device], ['', '', 'a b'])
})

test('rechaza sin texto, sin tipo, con muchas fotos o con una que no es JPG', async () => {
  const { readObservation } = load()
  const error = async (...args) => { const r = await readObservation(form(...args)); assert.equal(r.ok, false); return r.error }
  assert.match(await error({ body: ' hey ' }), /un poco más/)
  assert.match(await error({ body: '👍👍👍👍' }), /un poco más/)
  assert.match(await error({ body: 'x'.repeat(4001) }), /muy largo/)
  assert.match(await error({ kind: 'queja' }), /Elige/)
  assert.match(await error({ id: 'x' }), /Recarga/)
  assert.match(await error({}, [JPG, JPG, JPG, JPG]), /hasta 3 fotos/)
  assert.match(await error({}, [Uint8Array.from([0x89, 0x50, 0x4E, 0x47])]), /no se pudo leer/)
  assert.match(await error({}, [new Uint8Array(0)]), /no llegó completa/)
  assert.match(await error({}, [new Uint8Array(shared.MAX_PHOTO_BYTES + 1)]), /pesa demasiado/)
})

test('las tres fotos más grandes caben en lo que recibe el servidor', () => {
  assert.ok(shared.MAX_PHOTOS * shared.MAX_PHOTO_BYTES < 4.2 * 1024 * 1024)
})

test('guarda las fotos en la carpeta de la tienda; si la base falla, las quita', async () => {
  const ctx = { storeId: 'tienda', uid: 'ana', isAdmin: false }
  const input = { id: ID, kind: 'idea', body: 'Ordenar por marca', screen: '/productos', device: '', version: '', photos: [JPG, JPG] }
  const good = fakeDb()
  await load(good.db).saveObservation(ctx, input)
  assert.deepEqual(good.log.uploaded.map(u => u[0]), ['observation-files', 'observation-files'])
  for (const [, path, type] of good.log.uploaded) { assert.match(path, /^tienda\/[0-9a-f-]{36}\.jpg$/); assert.equal(type, 'image/jpeg') }
  assert.equal(good.log.inserted[0].role, 'employee')
  assert.deepEqual([...good.log.inserted[0].photos], good.log.uploaded.map(u => u[1]))
  const bad = fakeDb({ failInsert: true })
  await assert.rejects(load(bad.db).saveObservation(ctx, input), /sin base/)
  assert.deepEqual(bad.log.removed, bad.log.uploaded.map(u => u[1]))
})

test('a los 90 días borra las fotos y deja el texto; si el almacén falla, no las da por borradas', async () => {
  const now = Date.parse('2027-06-01T15:00:00Z')
  const rows = [{ id: 'a', photos: ['t/1.jpg', 't/2.jpg'] }]
  const good = fakeDb({ rows })
  assert.equal(await load(good.db).cleanupObservationPhotos(now), 1)
  assert.deepEqual(good.log.filters.find(f => f[0] === 'lt'), ['lt', 'closed_at', '2027-03-03T15:00:00.000Z'])
  assert.deepEqual(good.log.removed, ['t/1.jpg', 't/2.jpg'])
  assert.deepEqual(JSON.parse(JSON.stringify(good.log.updated)), [{ photos: [], photos_deleted_at: '2027-06-01T15:00:00.000Z' }])
  const bad = fakeDb({ rows, failRemove: true })
  await assert.rejects(load(bad.db).cleanupObservationPhotos(now), /sin almacén/)
  assert.equal(bad.log.updated.length, 0)
})

test('el aviso al celular dice qué es, de quién y abre esa observación', () => {
  const push = load().observationPush({ id: ID, kind: 'falla', body: 'El filtro\nno jala ' + 'x'.repeat(300) }, 'Valeria', 'Pinturas La Luz')
  assert.equal(push.title, 'Algo falla · Pinturas La Luz')
  assert.match(push.body, /^Valeria: El filtro no jala/)
  assert.equal(push.body.length, 160)
  assert.equal(push.url, `/observaciones?id=${ID}`)
})

test('el correo «Ya quedó» cita lo que escribió, sin dejar pasar HTML', () => {
  const email = load().observationDoneEmail({ name: 'Valeria Soto', body: 'Sale <b>Cholula</b>\ny no debe', createdAt: '2027-01-02T03:00:00Z' }, 'Ya está arreglado.', 'https://www.matices.app')
  assert.equal(email.subject, 'Ya quedó lo que nos contaste')
  // La fecha es la de México, no la de UTC
  assert.match(email.text, /^Hola, Valeria\. El 1 de enero nos escribiste:/)
  assert.match(email.html, /Sale &lt;b&gt;Cholula&lt;\/b&gt;<br>y no debe/)
  assert.match(email.html, /Ya está arreglado\.<br><br>Gracias por avisarnos\./)
  assert.match(email.html, /Abrir Matices/)
  assert.doesNotMatch(load().observationDoneEmail({ name: 'Ana', body: 'Texto', createdAt: '2027-01-02T18:00:00Z' }, '', 'https://x.test').text, /undefined|null/)
})

test('el equipo y la pantalla se leen en corto', () => {
  const size = { width: 1440, height: 900 }
  const cases = {
    'Windows, Chrome': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
    'Windows, Edge': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0',
    'Mac, Safari': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
    'iPhone, Safari': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
    'iPhone, Chrome': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0 Mobile/15E148 Safari/604.1',
    'Android, Chrome': 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
  }
  for (const [label, ua] of Object.entries(cases)) assert.equal(deviceLabel({ ua, ...size }), `${label} · 1440 × 900`)
  assert.match(deviceLabel({ ua: cases['Mac, Safari'], platform: 'MacIntel', maxTouchPoints: 5, ...size }), /^iPad, Safari/)
  // La búsqueda de alguien no viaja con la pantalla
  assert.equal(screenOf('/contactos', '?q=Juan&zone=Centro'), '/contactos')
  assert.equal(screenOf('/comercial', '?tab=oportunidades&id=1'), '/comercial?tab=oportunidades')
  assert.equal(screenLabel('/comercial?tab=oportunidades'), 'Oportunidades')
  assert.equal(screenLabel('/cotizaciones/123'), 'Cotizaciones')
  assert.equal(screenLabel('/'), 'Inicio')
  assert.equal(screenLabel('/otra'), '/otra')
  assert.equal(screenLabel(''), 'Sin dato')
})
