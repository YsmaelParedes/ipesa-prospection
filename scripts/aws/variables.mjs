// Variables de Matices en un ambiente de Amplify.
//   node scripts/aws/variables.mjs check production
//       Dice cuáles faltan. Solo lee nombres.
//   node scripts/aws/variables.mjs file <archivo.env> [otro.env]
//       Revisa sin conectarse a nada: qué falta y qué no parece correcto. Con dos
//       archivos se juntan, y manda el segundo donde tenga valor (Vercel + los que no deja ver).
//   node scripts/aws/variables.mjs apply production <archivo.env>
//       Guarda las del archivo. Nunca imprime valores: las secretas entran
//       cifradas y por la entrada estándar. El archivo va fuera de la carpeta
//       del proyecto (el repositorio es público) y se borra al terminar.
// Las de Vercel se bajan con `vercel env pull`; las que Vercel guarda como
// «Sensitive» salen vacías y hay que copiarlas de cada servicio.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { parseEnv } from 'node:util'

const secret = true, optional = true, scope = 'BACKEND'
// `looks`: la forma que debe tener el valor. Atrapa una llave de prueba, incompleta o puesta en otro renglón
const id = v => /^\d{5,30}$/.test(v), uuid = v => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)
const starts = (...list) => v => list.some(x => v.startsWith(x)), bytes = n => v => Buffer.from(v, 'base64').length === n
export const VARIABLES = {
  // Las pone este programa
  MATICES_DB: { value: 'amplify' },
  NEXT_PUBLIC_SITE_URL: { value: 'https://www.matices.app' },
  AUTH_SMTP_USER: { value: 'resend', secret, scope },
  AUTH_SMTP_PASSWORD: { from: 'RESEND_API_KEY', secret, scope },
  // Puede ser nueva: los correos conectados se vuelven a conectar (2 el 2026-12-16; ninguna tienda tenía WhatsApp cifrado)
  CREDENTIALS_ENCRYPTION_KEY: { secret, looks: bytes(32) },
  RESEND_API_KEY: { secret, looks: starts('re_') },
  STRIPE_SECRET_KEY: { secret, looks: starts('sk_live_', 'rk_live_') },
  STRIPE_WEBHOOK_SECRET: { secret, looks: starts('whsec_') },
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: {},
  TURNSTILE_SECRET_KEY: { secret },
  // Pueden ser nuevas: cada dispositivo se registra otra vez al entrar (refreshDevicePush en lib/pushClient.ts)
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: { looks: bytes(65) },
  VAPID_PRIVATE_KEY: { secret, looks: bytes(32) },
  VAPID_SUBJECT: { optional },
  // WhatsApp
  WHATSAPP_APP_SECRET: { secret, looks: v => /^[0-9a-f]{32}$/i.test(v) },
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: { secret },
  NEXT_PUBLIC_META_APP_ID: { looks: id },
  NEXT_PUBLIC_WA_CONFIG_ID: { looks: id },
  // Una tienda todavía usa el número de estas tres (store_whatsapp.credentials_source = 'env')
  WHATSAPP_ACCESS_TOKEN: { secret },
  WHATSAPP_PHONE_NUMBER_ID: { looks: id },
  WHATSAPP_BUSINESS_ACCOUNT_ID: { looks: id },
  WHATSAPP_GRAPH_VERSION: { optional },
  // Correo conectado
  MICROSOFT_OAUTH_CLIENT_ID: { looks: uuid },
  // Entra muestra un «Id. de secreto» (uuid) junto al «Valor»: sirve el valor
  MICROSOFT_OAUTH_CLIENT_SECRET: { secret, looks: v => !uuid(v) },
  GOOGLE_OAUTH_CLIENT_ID: { looks: v => v.endsWith('.apps.googleusercontent.com') },
  GOOGLE_OAUTH_CLIENT_SECRET: { secret },
  // Sitio
  NEXT_PUBLIC_LEGAL_NAME: { optional },
  NEXT_PUBLIC_LEGAL_ADDRESS: { optional },
  NEXT_PUBLIC_CONTACT_EMAIL: { optional },
  NEXT_PUBLIC_CONTACT_WHATSAPP: { optional },
  NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: { optional },
  NEXT_PUBLIC_UMAMI_WEBSITE_ID: { optional },
  UMAMI_COLLECT_URL: { optional },
  UMAMI_SCRIPT_URL: { optional },
}
/** Las pone Amplify o Node, son de Supabase/Vercel, o solo se usan en el sitio viejo. */
export const NOT_NEEDED = [
  'AMPLIFY_BACKEND_URL', 'AMPLIFY_BACKEND_PUBLISHABLE_KEY', 'AMPLIFY_DEPLOYMENT_ID', 'BUCKET_NAME', 'BUCKET_REGION', 'NODE_ENV', 'NEXT_RUNTIME', 'NEXT_PHASE',
  'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_KEY', 'CRON_SECRET', 'MATICES_PAUSA',
]

/** Junta varios archivos; un renglón vacío o el aviso que deja Vercel en las «Sensitive» no cuenta como valor. */
export function merge(...texts) {
  return Object.assign({}, ...texts.map(t => Object.fromEntries(Object.entries(parseEnv(t)).filter(([, v]) => v.trim() && !/^[[<].*[\]>]$|^\W*(sensitive|secret|encrypted)\W*$/i.test(v.trim())))))
}

/** Qué guardar a partir de un archivo: { set: [[nombre, valor, reglas]], missing: [nombre], skipped: [nombre], odd: [nombre] } */
export function plan(file) {
  const out = { set: [], missing: [], skipped: [], odd: [] }
  for (const [name, rules] of Object.entries(VARIABLES)) {
    const value = rules.value ?? file[rules.from ?? name]?.trim()
    if (value) out.set.push([name, value, rules])
    // La clave del correo sale de la de Resend: si falta, se pide esa y no una que no está en el archivo
    else if (!rules.from) (rules.optional ? out.skipped : out.missing).push(name)
    if (value && rules.looks && !rules.looks(value)) out.odd.push(name)
  }
  return out
}

function aws(args, input) {
  const run = spawnSync('aws', ['amplifygen3', ...args], { input, encoding: 'utf8' })
  if (run.status !== 0) throw new Error((run.stderr || run.error?.message || 'aws falló').trim())
  return run.stdout
}

/** Lee los archivos y dice qué les falta, sin mostrar ningún valor. */
function readFiles(sources) {
  const root = path.resolve(import.meta.dirname, '../..')
  for (const source of sources) {
    const from = path.relative(root, path.resolve(source))
    if (!from.startsWith('..') && !path.isAbsolute(from)) throw new Error('Ese archivo está dentro del proyecto, que es público: guárdalo en otra carpeta')
  }
  const result = plan(merge(...sources.map(source => fs.readFileSync(source, 'utf8'))))
  if (result.missing.length) console.error(`Faltan en el archivo: ${result.missing.join(', ')}`)
  if (result.odd.length) console.error(`No parecen correctas (de prueba, incompletas o de otro renglón): ${result.odd.join(', ')}`)
  return result
}

if (import.meta.main && process.argv[2] === 'file' && process.argv[3]) {
  const { set, missing, odd } = readFiles(process.argv.slice(3))
  if (!missing.length && !odd.length) console.log(`El archivo está completo: ${set.length} variables`)
  process.exitCode = missing.length || odd.length ? 2 : 0
} else if (import.meta.main) {
  const [mode, env, ...sources] = process.argv.slice(2)
  if (!['check', 'apply'].includes(mode) || !['preview', 'production'].includes(env) || (mode === 'apply') !== sources.length > 0) {
    console.error('Uso: node scripts/aws/variables.mjs file <archivo.env> [otro.env]\n     node scripts/aws/variables.mjs check <preview|production>\n     node scripts/aws/variables.mjs apply <preview|production> <archivo.env> [otro.env]')
    process.exit(1)
  }
  if (mode === 'apply') {
    const { set, missing, skipped, odd } = readFiles(sources)
    if (missing.length || (odd.length && env === 'production')) {
      console.error('No se guardó nada.')
      process.exit(1)
    }
    for (const [name, value, rules] of set) {
      const common = ['--env', env, ...(rules.scope ? ['--scope', rules.scope] : [])]
      if (rules.secret) aws(['var', 'set', name, '--secret', ...common], value)
      else aws(['var', 'set', name, value, ...common])
      console.log('✔', name)
    }
    if (skipped.length) console.log('Opcionales sin valor:', skipped.join(', '))
  }
  const saved = new Set(JSON.parse(aws(['var', 'list', '--env', env, '--output', 'json'])).Variables?.map(v => v.Key))
  const missing = Object.entries(VARIABLES).filter(([name, r]) => !r.optional && !saved.has(name)).map(([name]) => name)
  const off = Object.entries(VARIABLES).filter(([name, r]) => r.optional && !saved.has(name)).map(([name]) => name)
  console.log(missing.length ? `Faltan en ${env}: ${missing.join(', ')}` : `${env} tiene todas las variables necesarias`)
  if (off.length) console.log('Opcionales sin poner:', off.join(', '))
  process.exitCode = missing.length ? 2 : 0
}
