// ── Matices — reloj de las tareas automáticas ────────────────────────────
// Worker de Cloudflare con Cron Triggers (Amplify no tiene tareas programadas).
//
// Cada minuto (avisos a la hora y Correo): lee la hora que la app publica en
// /reloj.txt y solo la llama cuando ya llegó. Casi nunca hay nada, y así ni el
// servidor ni la base se despiertan (lib/clock.ts). Ante cualquier error al
// leerla, llama a la app: un aviso no se pierde por esto.
//
// Una vez al día (DAILY): el resumen de la mañana y la limpieza.
//
//   CRON_KEY  (secreto) llave de 64 caracteres hex; la base guarda solo su
//             SHA-256 en public.cron_keys (name = 'cloudflare-avisos').
//   APP_URL   (variable) https://www.matices.app
//   CLOCK_URL (variable) https://www.matices.app/reloj.txt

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
  if (await clockReached(env.CLOCK_URL)) await callApp(env, '/api/cron/reminders')
}

async function callApp(env, path) {
  const res = await fetch(`${env.APP_URL}${path}`, {
    headers: { Authorization: `Bearer ${env.CRON_KEY}`, 'User-Agent': 'matices-avisos' },
    signal: AbortSignal.timeout(58_000),
  })
  // Un error queda en los registros del Cron Trigger en Cloudflare
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
}

/** ¿Ya es la hora publicada? Es una hora ISO, «nada» o «ahora». Ante la duda, sí. */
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
