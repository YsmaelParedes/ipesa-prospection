/**
 * Cotizaciones: el modelo que comparten el editor, la hoja (vista previa y
 * página del cliente), el PDF y el servidor. Funciones puras, sin red.
 *
 * Los precios se capturan sin IVA (como en un punto de venta) y los totales se
 * calculan en centavos para que la hoja, el PDF y la base den lo mismo. Un
 * renglón del catálogo lleva el IVA de su producto (16 %, 8 % o exento); uno
 * escrito a mano, el de la cotización. Una cotización sin IVA no lo cobra.
 */

import { APP_NAME } from './brand'

/**
 * Pie de toda cotización, en los dos planes (hoja, página del cliente y PDF):
 * la marca de Matices con un enlace que Umami cuenta aparte (utm_source=cotizacion).
 */
export const QUOTE_BRAND = {
  lead: 'Haz crecer tu negocio con ',
  name: `${APP_NAME} CRM`,
  url: 'https://www.matices.app/?utm_source=cotizacion',
} as const

export const QUOTE_STATUSES = ['draft', 'sent', 'accepted', 'rejected'] as const
export type QuoteStatus = typeof QUOTE_STATUSES[number]
/** Lo que se ve: «Vencida» no se guarda, sale de la fecha de validez. */
export type QuoteDisplayStatus = QuoteStatus | 'expired'

export const STATUS_INFO: Record<QuoteDisplayStatus, { label: string; tone: 'muted' | 'info' | 'ok' | 'danger' | 'warn' }> = {
  draft:    { label: 'Borrador',  tone: 'muted' },
  sent:     { label: 'Enviada',   tone: 'info' },
  accepted: { label: 'Aceptada',  tone: 'ok' },
  rejected: { label: 'Rechazada', tone: 'danger' },
  expired:  { label: 'Vencida',   tone: 'warn' },
}

/** IVA de un producto y de un renglón del catálogo: 16 %, 8 % (zona fronteriza) o exento. */
export const TAX_RATES = [16, 8, 0] as const
export const UNIT_SUGGESTIONS = ['pza', 'L', 'galón', 'cubeta', 'kg', 'm²', 'servicio'] as const
export const MAX_ITEMS = 100
export const MAX_TOTAL = 999_999_999

/** Cómo se manda: queda en la cotización y define el tipo de actividad en Comercial. */
export const SEND_VIAS = ['whatsapp', 'correo', 'chat', 'compartir', 'enlace', 'en_persona'] as const
export type SendVia = typeof SEND_VIAS[number]
export const activityKindFor = (via: SendVia | null | undefined): 'whatsapp' | 'correo' | 'visita' =>
  via === 'correo' ? 'correo' : via === 'en_persona' || !via ? 'visita' : 'whatsapp'

/**
 * Un renglón. `product_id`: salió del catálogo (Productos) y su precio sigue a
 * la lista de precios de la cotización; `fallback`: ese producto no tenía
 * precio en la lista y se usó el de la principal; `tax_rate`: el IVA de ese
 * producto (los renglones guardados antes no lo tienen y llevan el de la
 * cotización). El cliente no ve ninguno.
 */
export type QuoteItem = {
  description: string; quantity: number; unit: string; price: number
  product_id?: string; fallback?: boolean; tax_rate?: number
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type QuoteSettings = {
  /** Días de validez de una cotización nueva. */
  validDays: number
  /** Condiciones que aparecen al pie (se pueden cambiar en cada cotización). */
  terms: string
  /** Una cotización nueva lleva IVA. */
  taxDefault: boolean
  /** 16 % (general) u 8 % (zona fronteriza). */
  taxRate: 16 | 8
  rfc: string
  legalName: string
}

export const DEFAULT_TERMS = 'Precios en pesos mexicanos. Sujetos a cambio sin previo aviso y a disponibilidad de producto.'

export const DEFAULT_QUOTE_SETTINGS: QuoteSettings = {
  validDays: 15, terms: DEFAULT_TERMS, taxDefault: true, taxRate: 16, rfc: '', legalName: '',
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Lo guardado en stores.quote_settings, con los valores por defecto donde falte algo. */
export function parseQuoteSettings(raw: unknown): QuoteSettings {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const days = Number(o.validDays)
  return {
    validDays: Number.isInteger(days) && days >= 1 && days <= 365 ? days : DEFAULT_QUOTE_SETTINGS.validDays,
    terms: typeof o.terms === 'string' ? o.terms.trim().slice(0, 2000) : DEFAULT_QUOTE_SETTINGS.terms,
    taxDefault: typeof o.taxDefault === 'boolean' ? o.taxDefault : DEFAULT_QUOTE_SETTINGS.taxDefault,
    taxRate: o.taxRate === 8 ? 8 : 16,
    rfc: str(o.rfc, 13).toUpperCase(),
    legalName: str(o.legalName, 200),
  }
}

/** Valida los ajustes que manda un administrador. */
export function validateQuoteSettings(raw: unknown): { ok: true; value: QuoteSettings } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'Ajustes inválidos' }
  const o = raw as Record<string, unknown>
  const days = Number(o.validDays)
  if (!Number.isInteger(days) || days < 1 || days > 365) return { ok: false, error: 'La validez va de 1 a 365 días' }
  if (typeof o.terms !== 'string' || o.terms.length > 2000) return { ok: false, error: 'Las condiciones exceden 2,000 caracteres' }
  if (typeof o.taxDefault !== 'boolean') return { ok: false, error: 'Elige si las cotizaciones llevan IVA' }
  if (o.taxRate !== 16 && o.taxRate !== 8) return { ok: false, error: 'La tasa de IVA es 16 % u 8 %' }
  const rfc = typeof o.rfc === 'string' ? o.rfc.trim().toUpperCase() : ''
  if (rfc && !/^[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}$/.test(rfc)) return { ok: false, error: 'El RFC no tiene un formato válido' }
  const legalName = typeof o.legalName === 'string' ? o.legalName.trim() : ''
  if (legalName.length > 200) return { ok: false, error: 'La razón social excede 200 caracteres' }
  return { ok: true, value: { validDays: days, terms: o.terms.trim(), taxDefault: o.taxDefault, taxRate: o.taxRate, rfc, legalName } }
}

const round = (n: number, decimals: number) => {
  const f = 10 ** decimals
  return Math.round((n + Number.EPSILON) * f) / f
}

/**
 * Renglones que manda el editor, ya limpios. Acepta renglones a medio llenar
 * (el borrador se guarda mientras se escribe); null si algo es inválido.
 */
export function parseItems(raw: unknown): { ok: true; items: QuoteItem[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) return { ok: false, error: 'Renglones inválidos' }
  if (raw.length > MAX_ITEMS) return { ok: false, error: `Una cotización lleva hasta ${MAX_ITEMS} renglones` }
  const items: QuoteItem[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') return { ok: false, error: 'Renglón inválido' }
    const o = r as Record<string, unknown>
    const description = typeof o.description === 'string' ? o.description.slice(0, 300) : ''
    const unit = typeof o.unit === 'string' ? o.unit.trim().slice(0, 20) : ''
    const quantity = Number(o.quantity ?? 0)
    const price = Number(o.price ?? 0)
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > 1_000_000) return { ok: false, error: 'Revisa la cantidad de los renglones' }
    if (!Number.isFinite(price) || price < 0 || price > 100_000_000) return { ok: false, error: 'Revisa el precio de los renglones' }
    const item: QuoteItem = { description, quantity: round(quantity, 3), unit, price: round(price, 2) }
    if (typeof o.product_id === 'string' && UUID.test(o.product_id)) {
      item.product_id = o.product_id.toLowerCase()
      if (o.fallback === true) item.fallback = true
      const rate = o.tax_rate === null || o.tax_rate === undefined || o.tax_rate === '' ? NaN : Number(o.tax_rate)
      if ((TAX_RATES as readonly number[]).includes(rate)) item.tax_rate = rate
    }
    items.push(item)
  }
  return { ok: true, items }
}

/** Un renglón cuenta (hoja, PDF, total) si tiene descripción o importe. */
export const isFilled = (it: QuoteItem) => it.description.trim() !== '' || (it.quantity > 0 && it.price > 0)

/** Importe de un renglón en centavos, con enteros (cantidad en milésimas × precio en centavos). */
const lineCents = (it: Pick<QuoteItem, 'quantity' | 'price'>) =>
  Math.round(Math.round(it.quantity * 1000) * Math.round(it.price * 100) / 1000)
export const lineTotal = (it: Pick<QuoteItem, 'quantity' | 'price'>) => lineCents(it) / 100

/**
 * IVA de un renglón: el de su producto si salió del catálogo; si no, el de la
 * cotización. En una cotización sin IVA, ninguno.
 */
export const lineTaxRate = (it: Pick<QuoteItem, 'tax_rate'>, quoteRate: number) =>
  !((Number(quoteRate) || 0) > 0) ? 0 : typeof it.tax_rate === 'number' ? it.tax_rate : Number(quoteRate)

export type Totals = { subtotal: number; discount: number; tax: number; total: number }

type PricedItem = Pick<QuoteItem, 'quantity' | 'price' | 'tax_rate'>

/**
 * Subtotal, descuento e IVA por tasa, en centavos. El descuento de la
 * cotización se reparte entre las tasas en proporción a su subtotal; lo que
 * sobra del redondeo va a la última, así suman el descuento exacto. Con una
 * sola tasa (todas las cotizaciones de antes) da lo mismo que cobrar la tasa
 * sobre el subtotal menos el descuento.
 */
function priceCents(items: PricedItem[], discountKind: 'percent' | 'amount', discountValue: number, taxRate: number) {
  const sub = items.reduce((sum, it) => sum + lineCents(it), 0)
  const value = Math.max(0, Number(discountValue) || 0)
  const disc = Math.min(sub, discountKind === 'percent' ? Math.round(sub * Math.min(value, 100) / 100) : Math.round(value * 100))
  const byRate = new Map<number, number>()
  for (const it of items) {
    const rate = lineTaxRate(it, taxRate)
    byRate.set(rate, (byRate.get(rate) ?? 0) + lineCents(it))
  }
  const rates = [...byRate.keys()].sort((a, b) => b - a)
  let left = disc
  const groups = rates.map((rate, i) => {
    const part = byRate.get(rate) ?? 0
    const share = i === rates.length - 1 ? left : sub ? Math.round(disc * part / sub) : 0
    left -= share
    return { rate, tax: Math.round(Math.max(0, part - share) * rate / 100) }
  })
  return { sub, disc, groups }
}

const totalsOf = ({ sub, disc, groups }: ReturnType<typeof priceCents>): Totals => {
  const tax = groups.reduce((sum, g) => sum + g.tax, 0)
  return { subtotal: sub / 100, discount: disc / 100, tax: tax / 100, total: (sub - disc + tax) / 100 }
}

export function computeTotals(
  items: PricedItem[],
  discountKind: 'percent' | 'amount', discountValue: number, taxRate: number,
): Totals {
  return totalsOf(priceCents(items, discountKind, discountValue, taxRate))
}

/** Lo que define los totales de una cotización. */
export type QuotePricing = Pick<QuoteDoc, 'items' | 'discount_kind' | 'discount_value' | 'tax_rate'>

/**
 * Totales de una cotización (solo cuentan los renglones llenos): lo mismo en
 * el editor, la hoja, el PDF y lo que se guarda.
 */
export const quoteTotals = (q: QuotePricing): Totals =>
  computeTotals(q.items.filter(isFilled), q.discount_kind, q.discount_value, q.tax_rate)

/** Lo que dibujan la hoja y el PDF: renglones, totales y sus etiquetas. */
export type QuoteSummary = {
  /** Los renglones que se ven (los llenos), con su importe. */
  lines: { item: QuoteItem; total: number }[]
  totals: Totals
  discountLabel: string
  /** Renglones de IVA en los totales (ninguno en una cotización sin IVA). */
  taxLines: { label: string; amount: number }[]
  /** La cotización es sin IVA: al pie va «Precios sin IVA». */
  noTax: boolean
}

export function quoteSummary(q: QuotePricing): QuoteSummary {
  const items = q.items.filter(isFilled)
  const cents = priceCents(items, q.discount_kind, q.discount_value, q.tax_rate)
  const noTax = !(q.tax_rate > 0)
  const taxed = cents.groups.filter(g => g.rate > 0)
  // Un renglón de IVA por tasa. Sin productos, el de la cotización; si todos son exentos, lo dice.
  const taxLines = noTax ? []
    : !cents.groups.length ? [{ label: `IVA ${fmtQty(q.tax_rate)} %`, amount: 0 }]
    : !taxed.length ? [{ label: 'IVA (exento)', amount: 0 }]
    : taxed.map(g => ({ label: `IVA ${fmtQty(g.rate)} %`, amount: g.tax / 100 }))
  return {
    lines: items.map(item => ({ item, total: lineTotal(item) })),
    totals: totalsOf(cents),
    discountLabel: q.discount_kind === 'percent' && q.discount_value > 0 ? `Descuento (${fmtQty(q.discount_value)} %)` : 'Descuento',
    taxLines,
    noTax,
  }
}

export function displayStatus(status: QuoteStatus, validUntil: string, today: string): QuoteDisplayStatus {
  return status === 'sent' && validUntil < today ? 'expired' : status
}

const moneyFmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** $1,336.03 (siempre con centavos, como en un ticket). */
export const fmtMoney = (n: number | string | null | undefined) => moneyFmt.format(Number(n) || 0).replace('MX$', '$')

const qtyFmt = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 })
export const fmtQty = (n: number) => qtyFmt.format(n)

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
/** 18 de septiembre de 2026 (fecha AAAA-MM-DD, sin zona). */
export function fmtLongDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return y && m && d ? `${d} de ${MONTHS[m - 1]} de ${y}` : ''
}

export const addDaysIso = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * #31 para usarlo tras «Cotización». Una que aún no se guarda es «Nueva»; una
 * subida (PDF o foto de otro sistema) no tiene folio de Matices: «subida».
 */
export const folioLabel = (folio: number | null) => (folio == null ? 'subida' : folio > 0 ? `#${folio}` : 'Nueva')
/** Lo que lee el cliente: «Cotización #31» o, si es subida, solo «Cotización». */
export const clientQuoteName = (folio: number | null) => (folio ? `Cotización #${folio}` : 'Cotización')
export const pdfFilename = (folio: number, storeName: string) =>
  `Cotizacion-${folio}-${storeName.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'tienda'}.pdf`

/** El mensaje que se propone para WhatsApp (el vendedor lo puede cambiar). */
export function whatsappMessage(q: { folio: number | null; client_name: string; total: number }, storeName: string, link: string): string {
  const first = q.client_name.trim().split(/\s+/)[0]
  return `Hola${first ? ` ${first}` : ''}, te comparto la ${clientQuoteName(q.folio).toLowerCase()} de ${storeName} por ${fmtMoney(q.total)}. Puedes verla y descargarla aquí: ${link}`
}

/**
 * El mensaje que se propone para el correo (va arriba del resumen y el PDF).
 * Si sale de la cuenta de Correo de la persona y tiene firma, cierra con su
 * firma (como al escribir en Correo); si no, con el nombre de la tienda.
 */
export function emailMessage(q: { client_name: string }, storeName: string, signature = ''): string {
  const first = q.client_name.trim().split(/\s+/)[0]
  const sign = signature.trim() ? `--\n${signature.trim()}` : storeName
  return `Hola${first ? ` ${first}` : ''}:\n\nTe envío la cotización que nos pediste. Va adjunta en PDF y también la puedes ver en línea.\n\nQuedo al pendiente de cualquier duda.\n\n${sign}`
}

/** Separa la firma (lo que va después de la última línea «--») para poner el resumen antes de ella. */
export function splitSignature(text: string): { body: string; signature: string } {
  const marks = [...text.matchAll(/(^|\n)-- ?\n/g)]
  const last = marks[marks.length - 1]
  if (!last || last.index === undefined) return { body: text.trim(), signature: '' }
  const signature = text.slice(last.index + last[0].length).trim()
  return signature ? { body: text.slice(0, last.index).trim(), signature } : { body: text.trim(), signature: '' }
}

/** Dirección pública de la cotización (la clave no se puede adivinar). */
export const quotePublicPath = (token: string) => `/cotizacion/${token}`

/** Lo que la hoja y el PDF necesitan de la tienda. */
export type QuoteStore = {
  name: string
  phone: string | null
  email: string | null
  address: string | null
  city: string | null
  state: string | null
  logoUrl: string | null
  rfc: string
  legalName: string
}

/** La cotización tal como la dibujan la hoja y el PDF. */
export type QuoteDoc = {
  folio: number
  status: QuoteStatus
  client_name: string
  client_phone: string
  client_email: string
  items: QuoteItem[]
  discount_kind: 'percent' | 'amount'
  discount_value: number
  tax_rate: number
  notes: string
  issued_on: string
  valid_until: string
  seller_name: string | null
}

export function storeAddressLines(s: Pick<QuoteStore, 'address' | 'city' | 'state'>): string[] {
  // «Puebla, Puebla» se dice una vez
  const same = s.city && s.state && s.city.trim().toLowerCase() === s.state.trim().toLowerCase()
  const place = (same ? [s.city] : [s.city, s.state]).filter(Boolean).join(', ')
  return [s.address, place ? `${place}, México` : null].filter((x): x is string => !!x && !!x.trim())
}
