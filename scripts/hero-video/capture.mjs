/**
 * Toma las pantallas del video con la app de verdad: abre `next dev` de este
 * proyecto con una sesión simulada y contesta /api con los datos inventados de
 * sample.mjs. No usa la base de datos, ni cuentas, ni internet.
 *
 * Deja en `dir` un PNG por toma (a 3×), `shots.js` con lo que mide cada una y
 * dónde quedó cada botón, y `fonts.css` con las letras de la app.
 */
import { spawn } from 'node:child_process'
import http from 'node:http'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { ARCE, ARCE_PHONE, at, world } from './sample.mjs'

const ROOT = path.resolve(import.meta.dirname, '../..')
const PORT = 3187, ACCOUNTS = 3188
const APP = `http://localhost:${PORT}`
/** Proporción de la ventana del video; de 961 px en adelante la app usa su diseño de computadora. */
const DESK = { width: 1120, height: 1040 }
/** Más ancha para las pantallas que así acomodan mejor sus columnas. */
const WIDE = { width: 1280, height: 1188 }
/** Un celular de 390×844 menos la barra de la hora (47 px), que dibuja stage.html. */
const PHONE = { width: 390, height: 797 }
export const REPLY = 'Claro, mañana a las 9 te las dejo ahí.'
const ANSWER = 'Va, me quedo con las 12 cubetas 👍'

async function startApp() {
  // El servicio de cuentas: a cualquier sesión le dice que es Valeria
  const accounts = http.createServer((_, res) => {
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ user: { id: 'demo', email: 'valeria@example.com', name: 'Valeria Soto', emailVerified: true, twoFactorEnabled: true } }))
  }).listen(ACCOUNTS, '127.0.0.1')
  const next = spawn(process.execPath, [path.join(ROOT, 'node_modules/next/dist/bin/next'), 'dev', '-p', String(PORT)], {
    cwd: ROOT, stdio: 'ignore', detached: true,
    env: { ...process.env, AMPLIFY_BACKEND_URL: `http://127.0.0.1:${ACCOUNTS}`, AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'demo', NEXT_PUBLIC_SITE_URL: APP, NEXT_TELEMETRY_DISABLED: '1' },
  })
  const stop = () => { accounts.close(); try { process.kill(-next.pid) } catch {} }
  for (let i = 0; ; i++) {
    if (await fetch(`${APP}/api/version`).then(r => r.ok, () => false)) return stop
    if (i > 120 || next.exitCode !== null) { stop(); throw new Error('No arrancó `next dev`. ¿Ya hay otro corriendo en este proyecto? Ciérralo e inténtalo de nuevo.') }
    await new Promise(r => setTimeout(r, 500))
  }
}

export async function capture(chromium, dir) {
  await mkdir(dir, { recursive: true })
  const stop = await startApp()
  const browser = await chromium.launch()
  const shots = {}

  async function open(route, viewport, time) {
    const phone = viewport === PHONE
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 3, locale: 'es-MX', timezoneId: 'America/Mexico_City', isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' })
    await ctx.addCookies([{ name: 'matices_session', value: 'demo', domain: 'localhost', path: '/' }])
    // Los recorridos de bienvenida y avisos de la primera vez, ya vistos
    await ctx.addInitScript(() => { try { localStorage.setItem('crm:guide:comercial-recorrido:v1', '1'); localStorage.setItem('crm:push-prompt:snoozed', '9999999999999') } catch {} })
    const store = world()
    await ctx.route('**/*', route => {
      const req = route.request(), url = new URL(req.url())
      if (url.origin !== APP || url.pathname === '/m.js') return route.abort()
      if (!url.pathname.startsWith('/api/')) return route.continue()
      let body = null
      try { body = req.postDataJSON() } catch {}
      const answer = store.answer(req.method(), url, body)
      if (answer === null) console.warn('  sin datos de ejemplo:', req.method(), url.pathname + url.search)
      return route.fulfill({ json: answer ?? {} })
    })
    const page = await ctx.newPage()
    page.setDefaultTimeout(60_000)   // la primera vez, `next dev` compila la pantalla
    await page.clock.setFixedTime(new Date(at(time)))
    await page.goto(APP + route)
    await page.addStyleTag({ content: 'nextjs-portal{display:none!important} *{caret-color:transparent!important} *,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important}' })

    const rectOf = async target => { const b = await target.boundingBox(); return b && [b.x, b.y, b.width, b.height].map(n => Math.round(n * 100) / 100) }
    const settle = async () => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(350) }
    return {
      page, store, rectOf, settle,
      /** Guarda la pantalla (o solo `clip`) y dónde está cada cosa de `marks`. */
      async shot(name, marks = {}, clip) {
        await settle()
        const rects = {}
        for (const [k, target] of Object.entries(marks)) rects[k] = await rectOf(target)
        await page.screenshot({ path: path.join(dir, `${name}.png`), ...(clip ? { clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3] } } : {}) })
        shots[name] = { size: clip ? [clip[2], clip[3]] : [viewport.width, viewport.height], ...(clip ? { at: [clip[0], clip[1]] } : {}), rects }
      },
    }
  }
  const grow = ([x, y, w, h], n) => [Math.floor(x - n), Math.floor(y - n), Math.ceil(w + n * 2), Math.ceil(h + n * 2)]

  /** Espera a que se quite un aviso que tapa la pantalla. */
  const quiet = page => page.locator('.toast-fixed').waitFor({ state: 'hidden', timeout: 10_000 })

  const scenes = {
    async inicio() {
      const t = await open('/', WIDE, '08:05')
      const { page } = t
      const call = page.getByRole('link', { name: 'Llamar: Ferretería Arce' })
      const day = page.getByRole('region', { name: 'Mi día' })
      const row = day.getByRole('listitem').first()
      await call.waitFor()
      await t.shot('inicio', { call, day, row })
      await call.hover()
      await t.shot('inicio-hover', {}, grow(await t.rectOf(call), 4))
      await writeFile(path.join(dir, 'fonts.css'), await page.evaluate(async () => {
        const out = []
        for (const sheet of document.styleSheets) for (const rule of sheet.cssRules) {
          if (!(rule instanceof CSSFontFaceRule)) continue
          const family = /outfit/i.test(rule.style.fontFamily) ? 'Outfit' : /manrope/i.test(rule.style.fontFamily) ? 'Manrope' : null
          const src = /url\("?([^")]+)"?\)/.exec(rule.style.src)?.[1]
          if (!family || !src) continue
          const blob = await fetch(new URL(src, sheet.href ?? location.href)).then(r => r.blob())
          const data = await new Promise(done => { const f = new FileReader(); f.onload = () => done(f.result); f.readAsDataURL(blob) })
          const range = rule.style.unicodeRange
          out.push(`@font-face{font-family:"${family}";font-weight:${rule.style.fontWeight || '400'};src:url(${data}) format("woff2")${range ? `;unicode-range:${range}` : ''}}`)
        }
        return out.join('\n')
      }))
    },

    async llamada() {
      const t = await open(`/contactos?id=${ARCE}&from=inicio`, PHONE, '09:03')
      const { page } = t
      const register = page.getByRole('button', { name: 'Registrar actividad' })
      await page.getByText('Cotización enviada').first().waitFor()
      await t.shot('ficha', { register })
      await register.tap()
      const result = page.getByRole('button', { name: /^Contactado/ }), save = page.getByRole('button', { name: 'Guardar', exact: true })
      await t.shot('registro', { result, save })
      await result.tap()
      await t.shot('registro-elegido', { result, save, date: page.getByRole('group', { name: 'Cuándo volver a contactar' }) })
      await save.tap()
      await page.getByText('Dar seguimiento').first().waitFor()
      await quiet(page)
      await t.shot('ficha-lista', { next: page.getByRole('region', { name: 'Siguiente paso' }) })
    },

    async whatsapp() {
      const t = await open(`/whatsapp?phone=${ARCE_PHONE}`, DESK, '11:19')
      const { page } = t
      const input = page.getByPlaceholder('Escribe un mensaje'), send = page.getByRole('button', { name: 'Enviar', exact: true })
      const said = page.getByText('¿Me la entregas mañana', { exact: false }).last()
      await said.waitFor()
      await t.shot('chat', { input, send, said })
      const box = await t.rectOf(input), sendBox = await t.rectOf(send)
      const composer = [Math.floor(box[0] - 6), Math.floor(box[1] - 10), Math.ceil(sendBox[0] + sendBox[2] - box[0] + 14), Math.ceil(box[3] + 20)]
      // Tecla por tecla: cada letra es una toma de la caja de escribir
      for (let i = 1; i <= REPLY.length; i++) { await input.fill(REPLY.slice(0, i)); await t.shot(`chat-tecla-${i}`, {}, composer) }
      await send.click()
      const mine = page.getByText(REPLY).last()
      await mine.waitFor()
      await t.shot('chat-enviado', { mine })
      t.store.reply(ANSWER)
      await page.reload()
      await page.addStyleTag({ content: 'nextjs-portal{display:none!important} *{caret-color:transparent!important}' })
      const theirs = page.getByText(ANSWER).last()
      await theirs.waitFor()
      await t.shot('chat-acepta', { theirs })
    },

    async venta() {
      const t = await open('/comercial?tab=oportunidades', DESK, '11:30')
      const { page } = t
      const column = name => page.getByRole('region', { name, exact: true })
      const card = name => column(name).getByRole('listitem').filter({ hasText: 'Ferretería Arce' })
      await card('Cotización enviada').waitFor()
      await t.shot('tablero', { card: card('Cotización enviada'), quotes: column('Cotización enviada'), won: column('Ganadas') })
      await card('Cotización enviada').hover()
      const win = card('Cotización enviada').getByRole('button', { name: 'Ganada' })
      await t.shot('tablero-hover', { win }, grow(await t.rectOf(card('Cotización enviada')), 6))
      await win.click()
      const save = page.getByRole('button', { name: 'Guardar', exact: true })
      await page.getByLabel('Monto de la venta').waitFor()
      await t.shot('venta', { save, form: page.getByRole('region', { name: 'Registrar actividad' }) })
      await save.click()
      await page.getByText('Ofrecer recompra').first().waitFor()
      await page.getByRole('button', { name: 'Oportunidades' }).first().click()
      await card('Ganadas').waitFor()
      await page.mouse.move(5, 5)
      await quiet(page)
      await t.shot('tablero-ganada', { card: card('Ganadas'), won: column('Ganadas') })
    },

    async equipo() {
      const t = await open('/reportes?tab=equipo', WIDE, '18:00')
      const { page } = t
      await page.getByText('Cada vendedor contra su meta de hoy').waitFor()
      await t.shot('equipo', { kpis: page.getByRole('region', { name: 'Números de hoy' }), people: page.locator('section', { hasText: 'Cada vendedor contra su meta de hoy' }).last() })
    },
  }

  try {
    await Promise.all(Object.entries(scenes).map(([name, run]) => run().catch(e => { throw new Error(`Escena «${name}»: ${e.message}`) })))
    await writeFile(path.join(dir, 'shots.js'), `window.SHOTS = ${JSON.stringify(shots)}\n`)
    return shots
  } finally {
    await browser.close()
    stop()
  }
}
