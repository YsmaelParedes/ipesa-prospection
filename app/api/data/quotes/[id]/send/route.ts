import { NextRequest, NextResponse } from 'next/server'
import { getServerSupabase, getUserNameMap, requireStore, type StoreContext } from '@/lib/supabase-server'
import { isUUID, jsonError, readJson, rpcUserError, serverError } from '@/lib/validation'
import { DAY, limitShared, tooMany } from '@/lib/rateLimit'
import { emailConfigured, escapeHtml, sendEmail } from '@/lib/email'
import { mailFailure, mailOf, quoteFromAccount, SEND_LIMIT_ERROR, SEND_LIMITS } from '@/lib/mail/server'
import { textToHtml } from '@/lib/mail/mime'
import { openOutbox } from '@/lib/whatsappOutbox'
import { WHATSAPP_NOT_CONNECTED } from '@/lib/storeWhatsApp'
import { waChatPhone } from '@/lib/phone'
import { MAX_CAPTION } from '@/lib/whatsappFiles'
import { planOf } from '@/lib/planCatalog'
import { APP_NAME } from '@/lib/brand'
import {
  SEND_VIAS, activityKindFor, clientQuoteName, emailMessage, fmtLongDate, fmtMoney, isFilled, pdfFilename, quotePublicPath, splitSignature,
  type SendVia,
} from '@/lib/quotes'
import { isImageFile } from '@/lib/quoteFiles'
import { readQuoteFile } from '@/lib/quoteFilesServer'
import { siteOrigin } from '@/lib/siteOrigin'
import {
  getQuote, getQuoteSettings, quoteStoreOf, quoteToClient, renderQuotePdf, sellerNameOf, storeToday, type QuoteRow,
} from '@/lib/quotesServer'

type Ctx = { params: Promise<{ id: string }> }

// Desde la cuenta de Correo, Outlook arma un borrador, sube el PDF y lo envía: puede tardar
export const maxDuration = 120

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
/** WhatsApp manda como foto una imagen de hasta 5 MB; más grande, como documento. */
const WA_IMAGE_MAX = 5 * 1024 * 1024

/** Lo que se adjunta: el PDF de Matices o el archivo que se subió. */
async function attachmentOf(q: QuoteRow, renderPdf: () => Promise<Buffer>, storeName: string) {
  if (q.file_path) {
    return { bytes: await readQuoteFile(q.file_path), mime: q.file_mime ?? 'application/pdf', filename: q.file_name ?? 'Cotizacion.pdf' }
  }
  return { bytes: new Uint8Array(await renderPdf()), mime: 'application/pdf', filename: pdfFilename(q.folio ?? 0, storeName) }
}

/** El resumen de la cotización (folio, total y vigencia) y el botón para verla en línea. */
function quoteCardHtml(q: QuoteRow, storeName: string, url: string): string {
  return `<div style="border:1px solid #e4e4e7;border-radius:6px;padding:14px 16px;margin:18px 0;font-family:Arial,Helvetica,sans-serif">
<div style="font-size:13px;color:#6b6b6a">${clientQuoteName(q.folio)} · ${escapeHtml(storeName)}</div>
<div style="font-size:22px;font-weight:bold;color:#131313;margin:4px 0">${fmtMoney(q.total)}</div>
<div style="font-size:13px;color:#6b6b6a">Válida hasta el ${fmtLongDate(q.valid_until)}</div>
</div>
<a href="${escapeHtml(url)}" style="display:inline-block;background:#131313;color:#fff;text-decoration:none;font-weight:bold;font-size:14px;font-family:Arial,Helvetica,sans-serif;padding:11px 18px;border-radius:6px">Ver cotización</a>`
}

const quoteLine = (q: QuoteRow, url: string) =>
  `${clientQuoteName(q.folio)} · ${fmtMoney(q.total)} · válida hasta el ${fmtLongDate(q.valid_until)}\nVer en línea: ${url}`

/** El correo que manda Matices a nombre de la tienda. */
function emailHtml(message: string, q: QuoteRow, storeName: string, url: string): string {
  const paragraphs = message.trim().split(/\n{2,}/).map(p => `<p style="margin:0 0 14px">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('')
  return `<!doctype html><html lang="es"><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#2d2d2c">
<div style="max-width:560px;margin:0 auto;padding:28px 16px">
<div style="background:#fff;border:1px solid #e4e4e7;border-radius:8px;padding:28px">
<div style="font-size:15px;line-height:1.55">${paragraphs}</div>
${quoteCardHtml(q, storeName, url)}
<p style="font-size:12px;color:#8f8f8e;margin:18px 0 0">${q.file_mime && q.file_mime !== 'application/pdf' ? 'La cotización va adjunta a este correo.' : 'El PDF va adjunto a este correo.'}</p>
</div>
<p style="font-size:11px;color:#8f8f8e;text-align:center;margin:14px 0 0">Enviado por ${escapeHtml(storeName)} con ${APP_NAME}</p>
</div></body></html>`
}

/**
 * El correo que sale de la cuenta del vendedor: como uno escrito en Correo
 * (su texto y su firma), con el resumen de la cotización antes de la firma.
 */
function accountEmail(message: string, q: QuoteRow, storeName: string, url: string): { html: string; plain: string } {
  const { body, signature } = splitSignature(message)
  const sig = signature ? `--\n${signature}` : ''
  return {
    html: `${textToHtml(body)}${quoteCardHtml(q, storeName, url)}${sig ? `<br><br>${textToHtml(sig)}` : ''}`,
    plain: `${body}\n\n${quoteLine(q, url)}${sig ? `\n\n${sig}` : ''}`,
  }
}

type Mail = { to: string; subject: string; message: string; url: string; file: () => ReturnType<typeof attachmentOf> }

/** Desde la cuenta de Correo del vendedor: queda en sus Enviados. Devuelve la respuesta de error, si la hay. */
async function sendFromAccount(ctx: StoreContext, q: QuoteRow, m: Mail): Promise<Response | null> {
  const mail = await mailOf(ctx)
  if (mail instanceof Response) return mail
  if (!(await limitShared(SEND_LIMITS(ctx.uid)))) return jsonError(SEND_LIMIT_ERROR, 429)
  const file = await m.file()
  const text = m.message || emailMessage(q, ctx.store.name, mail.account.signature)
  const name = q.client_name.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) || m.to
  try {
    await mail.client.send(
      { mode: 'new', refId: null, draftId: null, to: [{ name, email: m.to }], cc: [], bcc: [], subject: m.subject, text, attachments: [] },
      { original: null, ...accountEmail(text, q, ctx.store.name, m.url) },
      [{ name: file.filename, mime: file.mime, data: Buffer.from(file.bytes) }],
    )
    return null
  } catch (error) {
    return mailFailure('POST /api/data/quotes/[id]/send', error, 'No se pudo enviar el correo desde tu cuenta')
  }
}

/** Matices lo manda a nombre de la tienda; las respuestas le llegan al vendedor. */
async function sendFromMatices(ctx: StoreContext, q: QuoteRow, m: Mail): Promise<Response | null> {
  if (!emailConfigured()) return jsonError('El envío de correos no está disponible en este momento', 503)
  // Correos de cotizaciones por tienda al día: Litro poco (registro gratis), los planes de pago más
  const perDay = planOf(ctx.plan).dailyQuotes.emails
  if (!(await limitShared([{ key: `quote-email:${ctx.storeId}`, max: perDay, windowMs: DAY }]))) {
    return tooMany(`Tu tienda llegó al máximo de ${perDay} correos de cotizaciones por día. Mándala por WhatsApp o descarga el PDF.`, 3600)
  }
  const file = await m.file()
  await sendEmail({
    to: [m.to], subject: m.subject, text: `${m.message}\n\n${quoteLine(q, m.url)}`, html: emailHtml(m.message, q, ctx.store.name, m.url),
    from: { name: ctx.store.name, local: 'cotizaciones' },
    replyTo: ctx.user.email ?? undefined,
    attachments: [{ filename: file.filename, content: Buffer.from(file.bytes) }],
  })
  return null
}

/**
 * POST /api/data/quotes/[id]/send — { via, message?, email?, subject? }
 *  · correo con la cuenta que el vendedor conectó en Correo (Gmail u Outlook):
 *    sale de ahí, queda en sus Enviados y ahí le responden. Donde puede
 *    conectar cualquiera de las dos, sin cuenta no se envía (MAIL_NOT_CONNECTED).
 *  · correo sin cuenta, en tiendas sin Correo o que aún no pueden usar Gmail
 *    (quotesNeedAccount): Matices lo manda a nombre de la tienda; las
 *    respuestas le llegan al vendedor.
 *  · chat: el PDF por el WhatsApp de la tienda (Cubeta), dentro de las 24 h.
 *  · whatsapp, compartir, enlace, en_persona: el vendedor lo manda por su cuenta.
 * Después la marca como enviada y la registra en el sistema comercial (send_quote).
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  const ctx = await requireStore({ write: true })
  if (ctx instanceof Response) return ctx
  const { id } = await params
  if (!isUUID(id)) return jsonError('Cotización no encontrada', 404)
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const via = body.via as SendVia
  if (!(SEND_VIAS as readonly string[]).includes(via)) return jsonError('Elige cómo enviarla')
  const message = typeof body.message === 'string' ? body.message.trim() : ''

  try {
    const q = await getQuote(ctx, id)
    if (!q) return jsonError('Cotización no encontrada', 404)
    if (q.status !== 'draft' && q.status !== 'sent') return jsonError('Reabre la cotización para volver a enviarla', 409)
    if (!q.client_name.trim()) return jsonError('Escribe el nombre del cliente')
    if (!q.file_path && !q.items.some(isFilled)) return jsonError('Agrega al menos un producto')

    const origin = siteOrigin(req.nextUrl.origin)
    const url = `${origin}${quotePublicPath(q.share_token)}`

    if (via === 'correo' || via === 'chat') {
      const settings = await getQuoteSettings(ctx.storeId)
      const header = quoteStoreOf(ctx.store, settings)
      const seller = await sellerNameOf(ctx.storeId, q.created_by)
      const renderPdf = () => renderQuotePdf(q, header, seller, origin)

      if (via === 'correo') {
        const to = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
        if (!EMAIL_RE.test(to) || to.length > 254) return jsonError('Escribe un correo válido')
        if (message.length > 4000) return jsonError('El mensaje excede 4,000 caracteres')
        const typed = typeof body.subject === 'string' ? body.subject.replace(/[\r\n]+/g, ' ').trim() : ''
        const subject = (typed || `${clientQuoteName(q.folio)} de ${ctx.store.name}`).slice(0, 200)
        const mail: Mail = { to, subject, message, url, file: () => attachmentOf(q, renderPdf, ctx.store.name) }
        const failed = await quoteFromAccount(ctx) ? await sendFromAccount(ctx, q, mail) : await sendFromMatices(ctx, q, mail)
        if (failed) return failed
      } else {
        if (!ctx.modules.whatsapp) return jsonError('WhatsApp no está activo en tu tienda', 403)
        const phone = waChatPhone(q.client_phone)
        if (!phone) return jsonError('El cliente no tiene un teléfono válido para WhatsApp')
        if (message.length > MAX_CAPTION) return jsonError(`El mensaje excede ${MAX_CAPTION} caracteres`)
        const outbox = await openOutbox(ctx)
        if (!outbox) return jsonError(WHATSAPP_NOT_CONNECTED, 409)
        const file = await attachmentOf(q, renderPdf, ctx.store.name)
        const asImage = isImageFile(file.mime) && file.bytes.length <= WA_IMAGE_MAX
        const sent = await outbox.media(phone, {
          bytes: file.bytes, mime: file.mime, kind: asImage ? 'image' : 'document',
          filename: file.filename, caption: message,
        })
        if (sent.status === 'rejected') return NextResponse.json({ error: sent.error || 'WhatsApp no aceptó el envío', code: sent.code }, { status: 502 })
        if (sent.status === 'unrecorded') console.error('[quotes/send] el PDF salió pero no quedó en el historial del chat', sent.cause)
      }
    }

    const { data, error } = await getServerSupabase().rpc('send_quote', {
      p_store: ctx.storeId, p_actor: ctx.uid, p_quote: q.id, p_via: via, p_kind: activityKindFor(via), p_today: storeToday(ctx),
    })
    if (error) {
      const known = rpcUserError(error)
      if (known) return jsonError(known.message, known.status)
      throw error
    }
    const names = await getUserNameMap(ctx.storeId).catch(() => new Map<string, string>())
    return NextResponse.json({ quote: quoteToClient(data as QuoteRow, names, storeToday(ctx)), url })
  } catch (error) {
    return serverError('POST /api/data/quotes/[id]/send', error, 'No se pudo enviar la cotización')
  }
}
