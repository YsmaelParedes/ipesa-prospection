import { NextRequest, NextResponse } from 'next/server'
import { CONTACT_MAX, CONTACT_MIN_MESSAGE, contactInbox, contactTopic } from '@/lib/contactTopics'
import { emailConfigured, escapeHtml, sendEmail } from '@/lib/email'
import { reportError } from '@/lib/errorReport'
import { EMAIL_RE } from '@/lib/invitations'
import { clientIp, DAY, hashKey, HOUR, limitShared, tooMany } from '@/lib/rateLimit'
import { PLANS } from '@/lib/stores'
import { getSessionUser, resolveStoreContext } from '@/lib/supabase-server'
import { TURNSTILE_ERROR, verifyTurnstile } from '@/lib/turnstile'
import { jsonError, readJson } from '@/lib/validation'

/**
 * POST /api/public/contact — el formulario de /inicio/contacto.
 * { email, topic, name, store?, phone?, message, captcha, website }
 *
 * Manda el mensaje al buzón del tema (hola, soporte, facturacion o
 * privacidad) con «Responder» hacia quien escribió. No se guarda en la base.
 * Si quien escribe tiene sesión, se agrega su tienda y su plan, como hacía
 * el correo del botón Ayuda. `website` es un campo escondido: si viene
 * lleno, es un robot y se responde como si se hubiera enviado.
 */
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '')
/** Una sola línea: sin saltos (va en el asunto). */
const line = (v: unknown, max: number) => text(v, max).replace(/\s+/g, ' ')

export async function POST(req: NextRequest) {
  const body = await readJson(req)
  if (!body) return jsonError('No pudimos leer tu mensaje. Intenta de nuevo.')

  const email = line(body.email, 254).toLowerCase()
  const topic = contactTopic(body.topic)
  const name = line(body.name, CONTACT_MAX.name)
  const store = line(body.store, CONTACT_MAX.store)
  const phone = line(body.phone, CONTACT_MAX.phone)
  const message = text(body.message, CONTACT_MAX.message)

  if (!EMAIL_RE.test(email)) return jsonError('Escribe un correo válido')
  if (!topic) return jsonError('Elige de qué se trata')
  if (name.length < 2) return jsonError('Escribe tu nombre')
  if (message.length < CONTACT_MIN_MESSAGE) return jsonError('Cuéntanos un poco más en tu mensaje')
  if (phone && !/^[\d\s()+-]{7,20}$/.test(phone)) return jsonError('Revisa tu teléfono: solo números')

  // Robot: llenó el campo que nadie ve
  if (text(body.website, 200)) return NextResponse.json({ ok: true })

  const ip = clientIp(req)
  const slow = () => tooMany('Ya recibimos varios mensajes desde aquí. Intenta de nuevo en una hora o escríbenos directo por correo.', 60 * 60)
  if (!(await limitShared([
    { key: `contact:ip:${ip}`, max: 5, windowMs: HOUR },
    { key: `contact:ipday:${ip}`, max: 15, windowMs: DAY },
  ]))) return slow()
  if (!(await verifyTurnstile(body.captcha, req, 'contact'))) return jsonError(TURNSTILE_ERROR, 403)
  if (!(await limitShared([{ key: `contact:mail:${hashKey(email)}`, max: 3, windowMs: HOUR }]))) return slow()

  if (!emailConfigured()) {
    console.error('[POST /api/public/contact] RESEND_API_KEY no está configurada')
    return jsonError('No pudimos enviar tu mensaje. Escríbenos directo por correo.', 503)
  }

  // Con sesión: quién es y de qué tienda, para atenderlo sin preguntar
  let account: string[] = []
  try {
    const user = await getSessionUser()
    if (user) {
      const ctx = await resolveStoreContext(user)
      account = [
        `Usuario con sesión: ${user.email ?? ''}`,
        ...(ctx ? [`Tienda: ${ctx.store.name} (${ctx.store.slug})`, `Plan: ${PLANS[ctx.plan]?.label ?? ctx.plan}`, `Rol: ${ctx.isAdmin ? 'Administrador' : 'Vendedor'}`] : ['Sin tienda todavía']),
      ]
    }
  } catch { /* sin sesión o no se pudo leer: el mensaje sale igual */ }

  const rows: [string, string][] = [
    ['Tema', topic.label], ['Nombre', name], ['Correo', email],
    ...(store ? [['Tienda', store] as [string, string]] : []),
    ...(phone ? [['Teléfono', phone] as [string, string]] : []),
  ]
  const plain = [
    ...rows.map(([k, v]) => `${k}: ${v}`), '', message,
    ...(account.length ? ['', '---', ...account] : []),
  ].join('\n')
  const html = `
    <table style="font:14px/1.5 sans-serif;border-collapse:collapse">${rows.map(([k, v]) =>
      `<tr><td style="padding:2px 12px 2px 0;color:#666">${k}</td><td style="padding:2px 0"><strong>${escapeHtml(v)}</strong></td></tr>`).join('')}</table>
    <p style="font:15px/1.6 sans-serif;white-space:pre-wrap;margin:18px 0">${escapeHtml(message)}</p>
    ${account.length ? `<p style="font:12px/1.6 sans-serif;color:#666;border-top:1px solid #ddd;padding-top:10px">${account.map(escapeHtml).join('<br>')}</p>` : ''}`

  try {
    await sendEmail({
      to: [contactInbox(topic.id)],
      subject: `Contacto · ${topic.label} · ${name}`,
      html, text: plain,
      from: { name: `${name} (formulario)`, local: 'contacto' },
      replyTo: email,
    })
  } catch (error) {
    reportError({ source: 'server', context: 'POST /api/public/contact', error })
    return jsonError('No pudimos enviar tu mensaje. Intenta de nuevo o escríbenos directo por correo.', 502)
  }
  return NextResponse.json({ ok: true })
}
