/**
 * El diseño de todos los correos (solo servidor): tarjeta blanca sobre gris,
 * con la franja de pintura arriba en los de Matices (elegido el 2026-12-17).
 * Tablas y estilos en línea para que se vea igual en Gmail, Outlook y Apple
 * Mail; las clases m-* solo dan el modo oscuro y el celular donde el
 * programa de correo las respeta. Los correos de acceso (email-templates/)
 * salen de aquí con scripts/email-templates.cjs.
 *
 * Todo el texto que recibe se escapa aquí; `body` ya es HTML armado con estas
 * piezas.
 */
import { APP_NAME } from './brand'
import { escapeHtml } from './email'

/** Las ligas y el logo van siempre al sitio real: un correo se abre semanas después. */
const SITE = 'https://www.matices.app'
const FONT = 'Arial,Helvetica,sans-serif'
/** La franja de pintura: celdas de color (Outlook no pinta degradados). */
const PAINT = ['#E2E415', '#A2CF6B', '#4EC39C', '#00BBD9', '#E51585', '#FD0B2B']

/** Colores del modo oscuro, por clase (los mismos de la app). */
const DARK: Record<string, string> = {
  'm-bg': 'background:#0f0f10',
  'm-card': 'background:#18181b;border-color:#2a2a2f',
  'm-panel': 'background:#1f1f23',
  'm-box': 'border-color:#2a2a2f',
  'm-line': 'background:#2a2a2f',
  'm-ink': 'color:#f4f4f5',
  'm-text': 'color:#e2e2e5',
  'm-muted': 'color:#9d9da4',
  'm-tag': 'background:#12301c;color:#7fd99a',
  'm-btn-ink': 'background:#f4f4f5;color:#131313',
  // Un logo oscuro sobre fondo transparente no se vería
  'm-logo': 'background:#ffffff;padding:6px;border-radius:6px',
}
const rules = (prefix: string) =>
  Object.entries(DARK).map(([cls, css]) => `${prefix}.${cls}{${css.split(';').map(d => `${d} !important`).join(';')}}`).join('\n')

// Dos bloques: Gmail descarta uno entero si trae un selector que no entiende ([data-ogsc], de Outlook.com)
const STYLE = `<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (prefers-color-scheme:dark){
${rules('')}
}
@media (max-width:600px){
.m-outer{padding:24px 12px !important}
.m-pad{padding:28px 24px 30px !important}
.m-col{display:block !important;width:100% !important;padding:0 0 12px !important}
}
</style>
<style>
${rules('[data-ogsc] ')}
</style>`

export type EmailBrand = 'matices' | { store: string; logoUrl?: string | null }

/** Título grande, debajo del logo. */
export const emailTitle = (text: string) =>
  `<h1 class="m-ink" style="margin:28px 0 16px;font-family:${FONT};font-size:24px;line-height:30px;font-weight:bold;color:#131313">${escapeHtml(text)}</h1>`

/** Un párrafo (los saltos de línea se respetan). `gap`: espacio abajo. */
export const emailText = (text: string, gap = 16) =>
  `<p class="m-text" style="margin:0 0 ${gap}px;font-family:${FONT};font-size:15px;line-height:24px;color:#2d2d2c">${escapeHtml(text).replace(/\n/g, '<br>')}</p>`

/** Texto chico y gris (dudas, adjuntos). */
export const emailNote = (text: string, top = 24) =>
  `<p class="m-muted" style="margin:${top}px 0 0;font-family:${FONT};font-size:13px;line-height:20px;color:#6b6b6a">${escapeHtml(text)}</p>`

/** El botón: rojo en los de Matices, negro en los de una tienda (no es nuestra marca). */
export function emailButton(href: string, label: string, tone: 'brand' | 'ink' = 'brand') {
  const bg = tone === 'brand' ? '#E50A26' : '#131313'
  const cls = tone === 'ink' ? ' class="m-btn-ink"' : ''
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td${cls} style="border-radius:6px;background:${bg}">`
    + `<a href="${escapeHtml(href)}"${cls} style="display:inline-block;padding:13px 24px;font-family:${FONT};font-size:15px;line-height:18px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:6px;background:${bg}">${escapeHtml(label)}</a>`
    + `</td></tr></table>`
}

/** Recuadro gris claro (resumen de una cotización). `inner` ya es HTML. */
export const emailPanel = (inner: string, gap = 20, top = 0) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:${top}px 0 ${gap}px"><tr>`
  + `<td class="m-panel" style="background:#f7f7f8;border-radius:8px;padding:16px 20px;font-family:${FONT}">${inner}</td></tr></table>`

export type EmailPrice = { label: string; amount: string; unit: string; tag?: string }

/** Precios lado a lado (uno sobre otro en el celular). */
export function emailPrices(prices: EmailPrice[]) {
  const cell = (p: EmailPrice, i: number) => {
    const pad = prices.length < 2 ? '0' : i === 0 ? '0 6px 0 0' : '0 0 0 6px'
    const tag = p.tag
      ? `<td align="right" style="padding:0"><span class="m-tag" style="display:inline-block;font-size:12px;line-height:16px;font-weight:bold;color:#1E7A3C;background:#E5F6E9;border-radius:4px;padding:2px 6px">${escapeHtml(p.tag)}</span></td>`
      : ''
    return `<td class="m-col" width="${Math.floor(100 / prices.length)}%" valign="top" style="padding:${pad}">`
      + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="m-box" style="border:1px solid #e4e4e7;border-radius:8px;padding:14px 16px;font-family:${FONT}">`
      + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="m-muted" style="padding:0;font-size:13px;line-height:20px;color:#6b6b6a">${escapeHtml(p.label)}</td>${tag}</tr></table>`
      + `<div class="m-ink" style="font-size:24px;line-height:30px;font-weight:bold;color:#131313;margin:2px 0 0">${escapeHtml(p.amount)}</div>`
      + `<div class="m-muted" style="font-size:13px;line-height:20px;color:#6b6b6a">${escapeHtml(p.unit)}</div>`
      + `</td></tr></table></td>`
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px"><tr>${prices.map(cell).join('')}</tr></table>`
}

function header(brand: EmailBrand) {
  if (brand === 'matices') {
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>`
      + `<td style="vertical-align:middle;padding:0"><img src="${SITE}/email-logo.png" width="34" height="28" alt="" style="display:block;border:0"></td>`
      + `<td class="m-ink" style="vertical-align:middle;padding:0 0 0 10px;font-family:${FONT};font-size:22px;line-height:28px;font-weight:bold;letter-spacing:-0.5px;color:#131313">${APP_NAME}</td>`
      + `</tr></table>`
  }
  const top = brand.logoUrl
    ? `<img class="m-logo" src="${escapeHtml(brand.logoUrl)}" height="44" alt="${escapeHtml(brand.store)}" style="display:block;border:0;height:44px;width:auto;max-width:180px">`
    : `<div class="m-ink" style="font-family:${FONT};font-size:20px;line-height:26px;font-weight:bold;color:#131313">${escapeHtml(brand.store)}</div>`
  return `${top}<div class="m-line" style="height:1px;line-height:1px;font-size:0;background:#e4e4e7;margin:24px 0">&nbsp;</div>`
}

const STRIPE = `<tr><td style="padding:0;font-size:0;line-height:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>`
  + PAINT.map(c => `<td height="6" style="height:6px;background:${c};font-size:0;line-height:0">&nbsp;</td>`).join('')
  + `</tr></table></td></tr>`

/**
 * El correo completo. `footer`: renglones bajo la tarjeta (texto); los de
 * Matices suman el Centro de ayuda y el sitio. `preheader`: lo que se lee en
 * la bandeja junto al asunto.
 */
export function emailLayout({ title, brand, body, footer = [], preheader }: {
  title: string; brand: EmailBrand; body: string; footer?: string[]; preheader?: string
}): string {
  const links = brand === 'matices'
    ? [`<a href="${SITE}/inicio/ayuda" class="m-muted" style="color:#6b6b6a">Centro de ayuda</a> · <a href="${SITE}" class="m-muted" style="color:#6b6b6a">www.matices.app</a>`]
    : []
  const lines = [...footer.map(escapeHtml), ...links]
  return `<!doctype html>
<html lang="es"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(title)}</title>
${STYLE}
</head>
<body class="m-bg" style="margin:0;padding:0;background:#f4f4f5">
${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#f4f4f5">${escapeHtml(preheader)}</div>\n` : ''}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="m-bg" style="background:#f4f4f5"><tr>
<td class="m-outer" align="center" style="padding:40px 16px">
<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="m-card" style="max-width:560px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;border-collapse:separate;overflow:hidden">
${brand === 'matices' ? STRIPE : ''}<tr><td class="m-pad" style="padding:32px 40px 36px;font-family:${FONT};color:#2d2d2c">
${header(brand)}
${body}
</td></tr></table>
${lines.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px"><tr><td class="m-muted" align="center" style="padding:20px 0 0;font-family:${FONT};font-size:12px;line-height:18px;color:#6b6b6a">${lines.join('<br>')}</td></tr></table>` : ''}
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`
}
