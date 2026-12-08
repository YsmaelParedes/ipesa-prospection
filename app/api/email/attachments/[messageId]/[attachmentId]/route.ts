import { NextResponse } from 'next/server'
import { stashDownload } from '@/lib/mail/files'
import { mailFailure, requireMail } from '@/lib/mail/server'
import { isProviderId } from '@/lib/mail/validate'

/**
 * GET /api/email/attachments/:messageId/:attachmentId?name=&inline=1 — un
 * adjunto. Solo se muestran dentro del navegador las fotos (PNG, JPG, GIF,
 * WebP) y los PDF, según lo que de verdad traen; todo lo demás se descarga,
 * para que un archivo HTML de un correo nunca corra dentro de Matices. Si
 * pasa de 4 MB (Vercel no deja responder más de 4.5 MB) se descarga con una
 * dirección firmada que dura un minuto.
 */
const MAX_DIRECT = 4 * 1024 * 1024

function sniff(data: Buffer): string | null {
  const h = data.subarray(0, 12)
  if (h[0] === 0x89 && h.toString('latin1', 1, 4) === 'PNG') return 'image/png'
  if (h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return 'image/jpeg'
  if (h.toString('latin1', 0, 4) === 'GIF8') return 'image/gif'
  if (h.toString('latin1', 0, 4) === 'RIFF' && h.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  if (h.toString('latin1', 0, 4) === '%PDF') return 'application/pdf'
  return null
}

const cleanName = (name: string | null) => (name ?? 'archivo').replace(/[\r\n"\\/]+/g, '_').trim().slice(0, 200) || 'archivo'

export async function GET(req: Request, { params }: { params: Promise<{ messageId: string; attachmentId: string }> }) {
  const m = await requireMail()
  if (m instanceof Response) return m
  const { messageId, attachmentId } = await params
  if (!isProviderId(messageId) || !/^[A-Za-z0-9_=+/-]{1,2000}$/.test(attachmentId)) return NextResponse.json({ error: 'Adjunto inválido' }, { status: 400 })
  const sp = new URL(req.url).searchParams
  const name = cleanName(sp.get('name'))
  const inline = sp.get('inline') === '1'
  try {
    const data = await m.client.attachment(messageId, attachmentId)
    const type = sniff(data)
    if (data.length > MAX_DIRECT) {
      return NextResponse.redirect(await stashDownload(m.ctx.uid, data, name, type ?? 'application/octet-stream'), 303)
    }
    const showInline = inline && !!type
    return new Response(new Uint8Array(data), {
      headers: {
        'Content-Type': type ?? 'application/octet-stream',
        'Content-Disposition': `${showInline ? 'inline' : 'attachment'}; filename="${name.replace(/[^\x20-\x7E]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN',
        'Referrer-Policy': 'no-referrer',
        'Cache-Control': 'private, max-age=600',
        ...(type === 'application/pdf' ? {} : { 'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; sandbox" }),
      },
    })
  } catch (error) {
    return mailFailure('GET /api/email/attachments', error, 'No se pudo descargar el adjunto')
  }
}
