import { mailFailure, requireMail } from '@/lib/mail/server'
import { bodyInner, escapeHtml } from '@/lib/mail/mime'
import { isProviderId } from '@/lib/mail/validate'

/**
 * GET /api/email/frame/:id?full=1 — el cuerpo de un mensaje como página
 * aparte, para mostrarlo dentro de un recuadro aislado (iframe con sandbox).
 * Aquí nunca corre código: la política de seguridad no deja ejecutar nada,
 * ni enviar formularios, y los enlaces se abren en otra pestaña. Las
 * imágenes sí se cargan, como en Gmail. Sin ?full=1, el texto citado de
 * Gmail queda escondido (la pantalla ofrece «Mostrar texto citado»).
 * next.config.ts deja esta ruta fuera de las cabeceras generales.
 */
const CSP = [
  "default-src 'none'",
  "img-src https: data: 'self'",
  "style-src 'unsafe-inline' https:",
  "font-src https: data:",
  "frame-ancestors 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  'sandbox allow-same-origin allow-popups allow-popups-to-escape-sandbox',
].join('; ')

const BASE_CSS = `html,body{margin:0;padding:0;background:#fff}
body{font:14px/1.55 Arial,Helvetica,sans-serif;color:#202124;overflow-wrap:anywhere;word-wrap:break-word}
img{max-width:100%;height:auto}table{max-width:100%}pre{white-space:pre-wrap}a{color:#1A5FA8}
.mtx-plain{white-space:pre-wrap;font:14px/1.55 Arial,Helvetica,sans-serif}`
const HIDE_QUOTES = `.gmail_quote:has(> blockquote),blockquote[type="cite"]{display:none!important}`

const URL_RE = /\b(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/g

const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': CSP,
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}

/** Si algo falla, el recuadro muestra un aviso legible (no el error en crudo). */
async function failPage(res: Response) {
  const message = res.headers.get('content-type')?.includes('json')
    ? ((await res.json().catch(() => null)) as { error?: string } | null)?.error
    : await res.text().catch(() => '')
  const text = (message || 'No se pudo abrir este correo').trim().replace(/[.!]*$/, '.')
  const inner = `<p style="margin:16px 0;color:#5f6368">${escapeHtml(text)}</p>`
  return new Response(page(inner, '', false), { status: res.status, headers: { ...HEADERS, 'Cache-Control': 'no-store' } })
}

function page(inner: string, styles: string, hideQuotes: boolean) {
  // rel primero: si el enlace ya trae uno, el navegador se queda con este
  const body = inner.replace(/<a(?=[\s>])/gi, '<a rel="noopener noreferrer"')
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><base target="_blank">`
    + `<style>${BASE_CSS}${hideQuotes ? HIDE_QUOTES : ''}</style>${styles}</head><body>${body}</body></html>`
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = await requireMail()
  if (m instanceof Response) return failPage(m)
  const { id } = await params
  if (!isProviderId(id)) return failPage(new Response('Correo inválido.', { status: 400 }))
  const full = new URL(req.url).searchParams.get('full') === '1'
  try {
    const body = await m.client.body(id, full)
    let html: string
    if (body.html !== null) {
      const styles = (body.html.match(/<style[^>]*>[\s\S]*?<\/style>/gi) ?? []).join('')
      let inner = bodyInner(body.html)
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<(iframe|object|embed|form)[\s\S]*?(<\/\1>|\/?>)/gi, '')
      // Imágenes incrustadas (cid:) → el adjunto, por la ruta autenticada
      inner = inner.replace(/(src\s*=\s*["']?)cid:([^"'\s>]+)/gi, (all, pre: string, cid: string) => {
        const att = body.inline[cid] ?? body.inline[decodeURIComponent(cid)]
        return att ? `${pre}/api/email/attachments/${encodeURIComponent(id)}/${encodeURIComponent(att)}?inline=1` : all
      })
      html = page(inner, styles, m.account.provider === 'google' && !full)
    } else {
      const text = escapeHtml(body.text ?? '').replace(URL_RE, u => `<a href="${u}">${u}</a>`)
      html = page(`<div class="mtx-plain">${text}</div>`, '', false)
    }
    return new Response(html, { headers: { ...HEADERS, 'Cache-Control': 'private, max-age=600' } })
  } catch (error) {
    return failPage(mailFailure('GET /api/email/frame', error, 'No se pudo abrir el correo.'))
  }
}
