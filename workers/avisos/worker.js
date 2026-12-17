// ── Matices — reloj de las tareas automáticas ────────────────────────────
// Worker de Cloudflare con Cron Triggers.
//
// Cada minuto (avisos a la hora y Correo): primero pregunta a la base si ya
// toca algo (public.reminders_due) y solo entonces llama a la app. Casi nunca
// hay nada, y despertar a la app ≈43,000 veces al mes gasta para nada; la
// pregunta es una lectura sobre un índice. Ante cualquier error al preguntar,
// llama a la app como antes: un aviso no se pierde por esto.
//
// Una vez al día (DAILY): en Amplify también le tocan el resumen de la mañana
// y la limpieza, porque ahí no hay tareas programadas. Con Vercel las lanza
// vercel.json: el reloj que está puesto es el que tenga su horario en la
// configuración (wrangler.toml o wrangler.amplify.toml), nunca los dos.
//
// En Amplify no se pregunta a la base, que así nunca dormiría (lib/clock.ts):
// la app publica en /reloj.txt la hora de lo siguiente y aquí solo se compara.
//
//   CRON_KEY  (secreto) llave de 64 caracteres hex; la base guarda solo su
//             SHA-256 en public.cron_keys (name = 'cloudflare-avisos').
//   APP_URL   (variable) https://www.matices.app
//   CLOCK_URL (variable) https://www.matices.app/reloj.txt — solo con Amplify
//   DUE_URL   (variable) dirección de reminders_due en la base
//   DUE_KEY   (variable) llave publicable de la base: es pública, la misma que
//             va en la app; sola no basta, hace falta CRON_KEY.

const DAILY = {
  '0 14 * * *': '/api/cron/agenda',     // 8:00 en el centro de México
  '0 15 * * *': '/api/cron/retention',  // 9:00
}

export default {
  async scheduled(event, env, ctx) {
    const daily = DAILY[event.cron]
    ctx.waitUntil(daily ? callApp(env, daily) : tick(env))
  },
}

async function tick(env) {
  if (await somethingDue(env)) await callApp(env, '/api/cron/reminders')
}

async function callApp(env, path) {
  const res = await fetch(`${env.APP_URL}${path}`, {
    headers: { Authorization: `Bearer ${env.CRON_KEY}`, 'User-Agent': 'matices-avisos' },
    signal: AbortSignal.timeout(58_000),
  })
  // Un error queda en los registros del Cron Trigger en Cloudflare
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
}

/** ¿Ya toca algo? Ante la duda (sin configurar o con error), sí. */
async function somethingDue(env) {
  if (env.CLOCK_URL) return clockReached(env.CLOCK_URL)
  if (!env.DUE_URL || !env.DUE_KEY) return true
  try {
    const res = await fetch(env.DUE_URL, {
      method: 'POST',
      headers: { apikey: env.DUE_KEY, 'Content-Type': 'application/json', 'User-Agent': 'matices-avisos' },
      body: JSON.stringify({ p_key: env.CRON_KEY }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) {
      console.error(`reminders_due HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
      return true
    }
    return (await res.json()) !== false
  } catch (err) {
    console.error('reminders_due', err)
    return true
  }
}

/** ¿Ya es la hora publicada? Es una hora ISO, «nada» o «ahora». */
async function clockReached(url) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'matices-avisos' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    if (!res.ok) { console.error(`reloj HTTP ${res.status}`); return true }
    const next = (await res.text()).trim()
    return next !== 'nada' && !(Date.parse(next) > Date.now())
  } catch (err) {
    console.error('reloj', err)
    return true
  }
}
