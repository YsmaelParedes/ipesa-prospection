const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { loadIsolated } = require('./register-typescript.cjs')

// El diseño único de los correos (lib/emailLayout.ts): el de Matices con la
// franja de pintura, el de una tienda con su logo, el modo oscuro, y que los
// correos de acceso de Amplify (email-templates/) salgan de lo mismo.
const layout = require('../lib/emailLayout.ts')
const { emailButton, emailLayout, emailNote, emailPrices, emailText, emailTitle } = layout
const PAINT = ['#E2E415', '#A2CF6B', '#4EC39C', '#00BBD9', '#E51585', '#FD0B2B']

test('el de Matices lleva la franja, el logo, el modo oscuro y las ligas de ayuda', () => {
  const html = emailLayout({
    title: 'Hola', brand: 'matices', preheader: 'Lo que se lee en la bandeja',
    body: [emailTitle('Título'), emailText('Uno\nDos'), emailButton('https://x.test/a?b=1&c=2', 'Entrar'), emailNote('Dudas')].join(''),
    footer: ['Te escribimos porque sí.'],
  })
  for (const color of PAINT) assert.match(html, new RegExp(`background:${color}`))
  assert.match(html, /src="https:\/\/www\.matices\.app\/email-logo\.png"/)
  assert.match(html, /<meta name="color-scheme" content="light dark">/)
  assert.match(html, /@media \(prefers-color-scheme:dark\)\{\n\.m-bg\{background:#0f0f10 !important\}/)
  assert.match(html, /\[data-ogsc\] \.m-card\{background:#18181b !important;border-color:#2a2a2f !important\}/)
  assert.match(html, /Uno<br>Dos/)
  assert.match(html, /href="https:\/\/x\.test\/a\?b=1&amp;c=2"/)
  assert.match(html, /background:#E50A26/, 'el botón de Matices es rojo')
  assert.match(html, /Te escribimos porque sí\.<br><a href="https:\/\/www\.matices\.app\/inicio\/ayuda"/)
  assert.match(html, /display:none[^>]*>Lo que se lee en la bandeja</)
  // Outlook de escritorio: ancho fijo
  assert.match(html, /<!--\[if mso\]><table role="presentation" width="560"/)
})

test('el de una tienda lleva su logo o su nombre, botón negro y nada de la marca de Matices arriba', () => {
  const withLogo = emailLayout({ title: 'x', brand: { store: 'Pinturas "Sol"', logoUrl: 'https://www.matices.app/archivos/store-assets/a.png' }, body: emailButton('https://x.test', 'Ver cotización', 'ink'), footer: ['Enviado por Pinturas "Sol" con Matices'] })
  assert.match(withLogo, /<img class="m-logo" src="https:\/\/www\.matices\.app\/archivos\/store-assets\/a\.png" height="44" alt="Pinturas &quot;Sol&quot;"/)
  assert.doesNotMatch(withLogo, /email-logo\.png/)
  assert.doesNotMatch(withLogo, /background:#E2E415/, 'sin la franja de pintura')
  assert.doesNotMatch(withLogo, /Centro de ayuda/)
  assert.match(withLogo, /class="m-btn-ink" style="border-radius:6px;background:#131313"/)

  const noLogo = emailLayout({ title: 'x', brand: { store: '<b>Tienda</b>' }, body: '' })
  assert.match(noLogo, />&lt;b&gt;Tienda&lt;\/b&gt;</)
})

test('los precios van en recuadros, el anual con su etiqueta', () => {
  const html = emailPrices([
    { label: 'Mensual', amount: '$1,799', unit: 'al mes' },
    { label: 'Anual', amount: '$17,990', unit: 'al año', tag: '2 meses gratis' },
  ])
  assert.equal(html.match(/class="m-col" width="50%"/g).length, 2)
  assert.match(html, /class="m-tag"[^>]*>2 meses gratis</)
  assert.match(emailPrices([{ label: 'Mensual', amount: '$1', unit: 'al mes' }]), /width="100%" valign="top" style="padding:0"/)
})

test('los correos de acceso (email-templates/) están al día con el diseño', () => {
  const { render, DIR } = require('../scripts/email-templates.cjs')
  for (const [file, html] of Object.entries(render())) {
    assert.equal(fs.readFileSync(path.join(DIR, file), 'utf8').replace(/\r\n/g, '\n'), html, `${file} no está al día: node scripts/email-templates.cjs`)
    // Amplify solo debe ver su asunto y su enlace como {{…}}
    assert.equal(html.match(/\{\{|\}\}/g).length, 4)
  }
})

test('el aviso de eliminación usa el mismo diseño', () => {
  const { retentionNoticeEmail } = loadIsolated('lib/storeRetention.ts', {
    mocks: {
      './accounts': {}, './brand': require('../lib/brand.ts'),
      './email': { emailConfigured: () => false, sendEmail: async () => assert.fail('no envía') },
      './emailLayout': layout,
      './retention': require('../lib/retention.ts'),
      './storeContext': { getDb: () => assert.fail('no consulta'), invalidateStoreContextCache: () => {} },
    },
    globals: { Date, Math, Number, String, Array, Object, Error, JSON, Promise, Intl },
  })
  const deleteAt = Date.parse('2027-01-20T18:00:00Z')
  const first = retentionNoticeEmail({ name: 'Tienda vieja', last_used_at: '2026-06-01T18:00:00Z' }, deleteAt, false, 'https://www.matices.app')
  assert.equal(first.subject, 'Tienda vieja se eliminará el 20 de enero de 2027 por falta de uso')
  assert.match(first.html, /<h1[^>]*>Tienda vieja se eliminará por falta de uso<\/h1>/)
  assert.match(first.html, /href="https:\/\/www\.matices\.app\/login"[^>]*>Entrar a mi tienda</)
  assert.match(first.html, /background:#E2E415/)
  assert.match(first.text, /Entrar: https:\/\/www\.matices\.app\/login/)
  const last = retentionNoticeEmail({ name: 'Tienda vieja', last_used_at: '2026-06-01T18:00:00Z' }, deleteAt, true, 'https://www.matices.app')
  assert.match(last.subject, /^Última semana: /)
  assert.match(last.html, /<h1[^>]*>Última semana para conservar Tienda vieja<\/h1>/)
})
