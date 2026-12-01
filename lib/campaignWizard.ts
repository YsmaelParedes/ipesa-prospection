/**
 * Reglas puras del asistente de Campañas (A quién → Plantilla → Enviar):
 * los filtros para elegir a quién, cómo se nombra un envío y cómo se arma el
 * mensaje de una plantilla con sus datos. Sin dependencias de React ni del
 * servidor (tests/campaign-wizard.test.cjs).
 */
import type { AudienceBlock, AudienceContact } from './campaignAudience'
import { STATUS_CHOICES, statusInfo } from './commercial'

export const NO_SEGMENT = 'Sin segmento'
export const ALL_CLIENTS = 'Todos los clientes'

export const segmentOf = (c: { segment: string | null }) => c.segment?.trim() || NO_SEGMENT

/** Para buscar sin importar mayúsculas ni acentos. */
export const plain = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Las plantillas de servicio no tienen la pausa de 24 h de marketing. */
export const isMarketing = (category?: string | null) => category !== 'UTILITY' && category !== 'AUTHENTICATION'

// ── A quién: filtros ─────────────────────────────────────────────────────────

export type FilterKey = 'zone' | 'segment' | 'stage' | 'owner' | 'channel'
/** Lo elegido en cada filtro: dentro de uno basta una opción («o»); entre filtros, todos («y»). */
export type Filters = Partial<Record<FilterKey, string[]>>
type Filterable = Pick<AudienceContact, 'segment' | 'zone' | 'stage' | 'owner' | 'channel'>

/** Los filtros en el orden en que se muestran; `none` es la opción de quien no tiene el dato. */
export const FILTERS: readonly { key: FilterKey; label: string; none: string }[] = [
  { key: 'zone', label: 'Zona', none: 'Sin zona' },
  { key: 'segment', label: 'Segmento', none: NO_SEGMENT },
  { key: 'stage', label: 'Etapa', none: statusInfo('nuevo').label },
  { key: 'owner', label: 'Vendedor', none: 'Sin vendedor' },
  { key: 'channel', label: 'Canal', none: 'Sin canal' },
]
const noneOf = (key: FilterKey) => FILTERS.find(f => f.key === key)!.none

/** El valor de un contacto en un filtro, tal como se ve («Sin zona» si no tiene). */
export function filterValue(c: Filterable, key: FilterKey): string {
  if (key === 'stage') return statusInfo(c.stage).label
  const raw = key === 'zone' ? c.zone : key === 'segment' ? c.segment : key === 'owner' ? c.owner : c.channel
  return raw?.trim() || noneOf(key)
}

export const hasFilters = (filters: Filters) => FILTERS.some(f => !!filters[f.key]?.length)

/** ¿Cumple todos los filtros? `skip`: sin contar ese (para los números de sus opciones). */
export function matchesFilters(c: Filterable, filters: Filters, skip?: FilterKey): boolean {
  for (const f of FILTERS) {
    const on = filters[f.key]
    if (f.key !== skip && on?.length && !on.includes(filterValue(c, f.key))) return false
  }
  return true
}

export type FilterOption = { value: string; count: number }

/**
 * Las opciones de un filtro y cuántas personas que pueden recibirla hay en
 * cada una con los demás filtros puestos. Solo las que tienen a alguien que
 * pueda recibirla (o ya están elegidas), en el orden del catálogo (las etapas,
 * en el de siempre) y «Sin …» al final.
 */
export function filterOptions(contacts: AudienceContact[], key: FilterKey, filters: Filters, order: string[] = []): FilterOption[] {
  const count = new Map<string, number>()
  for (const v of filters[key] ?? []) count.set(v, 0)
  for (const c of contacts) {
    if (c.block) continue
    const v = filterValue(c, key)
    count.set(v, (count.get(v) ?? 0) + (matchesFilters(c, filters, key) ? 1 : 0))
  }
  const ranks = key === 'stage' ? [...new Set(STATUS_CHOICES.map(s => statusInfo(s).label))] : order
  const rank = (v: string) => (key !== 'stage' && v === noneOf(key) ? 1e6 : ranks.includes(v) ? ranks.indexOf(v) : 1e5)
  return [...count].map(([value, n]) => ({ value, count: n }))
    .sort((a, b) => rank(a.value) - rank(b.value) || a.value.localeCompare(b.value, 'es'))
}

/** Quienes cumplen los filtros y no pueden recibirla, por motivo. */
export function blockedIn(contacts: AudienceContact[], filters: Filters): Partial<Record<AudienceBlock, number>> {
  const m: Partial<Record<AudienceBlock, number>> = {}
  for (const c of contacts) if (c.block && matchesFilters(c, filters)) m[c.block] = (m[c.block] ?? 0) + 1
  return m
}

const orNames = (names: string[]) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} o ${names[names.length - 1]}`)

/** Lo que se eligió, completo: «Zona: Angelópolis o Cholula · Segmento: Ferretería». */
export function describeFilters(filters: Filters): string {
  return FILTERS.filter(f => filters[f.key]?.length).map(f => `${f.label}: ${orNames(filters[f.key]!)}`).join(' · ')
}

/** El nombre corto del envío: «Angelópolis y Cholula · Ferretería». */
export function filtersLabel(filters: Filters): string {
  return FILTERS.filter(f => filters[f.key]?.length).map(f => shortNames(filters[f.key]!)).join(' · ')
}

/** «Pintores», «Pintores y Hogar», «Pintores, Hogar y Hoteles» o «Pintores, Hogar y 2 más». */
export function shortNames(names: string[]): string {
  if (names.length < 2) return names[0] ?? ''
  if (names.length < 4) return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
  return `${names[0]}, ${names[1]} y ${names.length - 2} más`
}

/** Todos los nombres: «Pintores, Hogar, Hoteles y Constructoras». */
export function fullNames(names: string[]): string {
  return names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
}

/** «buen_fin_2026» → «Buen fin 2026». */
export function templateTitle(name: string): string {
  const t = name.replace(/_/g, ' ').replace(/\s+/g, ' ').trim()
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : name
}

/** El primer nombre, igual que lo arma el servidor al personalizar ({{1}}). */
export const firstNameOf = (name: string | null | undefined) => (name || '').trim().split(/\s+/)[0] || 'cliente'

// ── El mensaje de una plantilla ──────────────────────────────────────────────

/** Un pedazo del cuerpo: texto fijo, el nombre de cada cliente o un dato que se escribe ({{v+1}}). */
export type BodyPart = { text: string } | { name: true } | { v: number }

const VAR = /\{\{\s*(\d+)\s*\}\}/g

/** Las variables del cuerpo ({{1}} → 0, {{2}} → 1…), sin repetir y en orden. */
export function variablesOf(body: string): number[] {
  return [...new Set(Array.from(body.matchAll(VAR), m => Number(m[1]) - 1))].filter(n => n >= 0).sort((a, b) => a - b)
}

/** El cuerpo en pedazos; con `personalize`, {{1}} es el nombre de cada cliente. */
export function bodyParts(body: string, personalize: boolean): BodyPart[] {
  const out: BodyPart[] = []
  let last = 0
  for (const m of body.matchAll(VAR)) {
    if (m.index! > last) out.push({ text: body.slice(last, m.index) })
    const v = Number(m[1]) - 1
    out.push(v === 0 && personalize ? { name: true } : { v })
    last = m.index! + m[0].length
  }
  if (last < body.length) out.push({ text: body.slice(last) })
  return out
}

/** Los datos que hay que escribir (todas las variables menos el nombre). */
export function blanksOf(body: string, personalize: boolean): number[] {
  return variablesOf(body).filter(v => !(v === 0 && personalize))
}

const GREETING = /^\s*[¡!]?\s*(hola|buen[oa]s?(\s+(d[ií]as|tardes|noches))?|estimad[oa]s?|querid[oa]s?|saludos|qu[eé]\s+tal|hey)\b[\s,:¡!]*\{\{\s*1\s*\}\}/i

/**
 * ¿{{1}} es el nombre del cliente? Sí cuando el mensaje empieza con él o con
 * un saludo seguido de él («Hola {{1}}, …»). Si no, se escribe como los demás
 * datos (y se puede cambiar en el paso 3).
 */
export function looksLikeName(body: string): boolean {
  return /^\s*\{\{\s*1\s*\}\}/.test(body) || GREETING.test(body)
}

/** Valores para el envío: {{n}} en orden (el {{1}} va vacío si es el nombre). */
export function paramsFor(body: string, personalize: boolean, values: Record<number, string>): string[] {
  const vars = variablesOf(body)
  const count = vars.length ? Math.max(...vars) + 1 : 0
  return Array.from({ length: count }, (_, i) => (i === 0 && personalize ? '' : (values[i] ?? '').trim()))
}

// ── Quién queda fuera ────────────────────────────────────────────────────────

export type OutReason = AudienceBlock | 'hold'

/** «3 sin WhatsApp», «1 se dio de baja»… */
export const OUT_WHY: Record<OutReason, [string, string]> = {
  opt_out: ['se dio de baja', 'se dieron de baja'],
  landline: ['con teléfono fijo', 'con teléfono fijo'],
  no_whatsapp: ['sin WhatsApp', 'sin WhatsApp'],
  hold: ['en pausa de 24 horas', 'en pausa de 24 horas'],
}

/** Etiqueta junto a una persona que no puede recibirla. */
export const BLOCK_TAG: Record<AudienceBlock, string> = {
  opt_out: 'Se dio de baja',
  landline: 'Teléfono fijo',
  no_whatsapp: 'Sin WhatsApp',
}
