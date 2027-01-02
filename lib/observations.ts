/**
 * Observaciones (cliente y servidor): lo que cada persona cuenta de Matices
 * desde la app, algo que falla o una idea, con hasta tres fotos. Las manda
 * components/observations/ObservationDialog.tsx y las revisa el operador de la
 * plataforma en /observaciones.
 */
import type { PlanId } from './planCatalog'
import { menuFor, pageAt } from './menu'

export const OBSERVATION_KINDS = ['falla', 'idea'] as const
export type ObservationKind = (typeof OBSERVATION_KINDS)[number]
export const KIND_LABELS: Record<ObservationKind, string> = { falla: 'Algo falla', idea: 'Idea' }

export const OBSERVATION_STATUSES = ['nueva', 'proceso', 'lista', 'descartada'] as const
export type ObservationStatus = (typeof OBSERVATION_STATUSES)[number]
export const OBSERVATION_STATUS_LABELS: Record<ObservationStatus, string> = {
  nueva: 'Nueva', proceso: 'En proceso', lista: 'Lista', descartada: 'Descartada',
}
/** Ya no hay nada que hacer con ella: desde ahí corre el plazo de las fotos. */
export const isClosed = (s: ObservationStatus) => s === 'lista' || s === 'descartada'

export const MIN_OBSERVATION = 5
export const MAX_OBSERVATION = 4000
/** Letras de verdad, como las cuenta la base (un emoji es una, no dos). */
export const textLength = (s: string) => [...s].length
export const MAX_NOTE = 2000
/** La línea que se agrega al correo «Ya quedó». */
export const MAX_REPLY = 600
export const MAX_PHOTOS = 3
/**
 * Lo más que pesa cada foto: las tres van juntas en una sola petición y el
 * servidor recibe alrededor de 4 MB. El navegador la reduce antes de mandarla.
 */
export const MAX_PHOTO_BYTES = 1_300_000
/** Observaciones por persona al día. */
export const MAX_PER_DAY = 20
/** Días que se guardan las fotos después de quedar Lista o Descartada. */
export const PHOTO_DAYS = 90

/** Cómo la ve el operador. */
export type Observation = {
  id: string
  kind: ObservationKind
  body: string
  status: ObservationStatus
  note: string
  /** Cuántas fotos tiene (cada una en /api/observations/<id>/photos/<n>). */
  photos: number
  photosDeletedAt: string | null
  createdAt: string
  notifiedAt: string | null
  /** Quién la mandó; null si ya no tiene cuenta. */
  author: { name: string; email: string } | null
  role: 'admin' | 'employee'
  store: { id: string; name: string; plan: PlanId }
  screen: string
  device: string
  version: string
}

export type ObservationList = {
  observations: Observation[]
  total: number
  counts: Record<ObservationStatus, number>
  stores: { id: string; name: string }[]
}

export const photoUrl = (id: string, n: number) => `/api/observations/${id}/photos/${n}`

const EVERY_PAGE = menuFor({ isAdmin: true, modules: null, reports: true, mail: true, operator: true })

/** La pantalla por su nombre en el menú («Contactos»); si no es del menú, su dirección. */
export function screenLabel(screen: string): string {
  const [path, query] = screen.split('?')
  const page = path ? pageAt(EVERY_PAGE, path, new URLSearchParams(query).get('tab')) : null
  return page?.label ?? (screen || 'Sin dato')
}

/**
 * Desde qué pantalla escribe: la dirección y, si tiene, su pestaña. Los demás
 * parámetros no se mandan: pueden llevar lo que alguien buscó.
 */
export function screenOf(pathname: string, search: string): string {
  const tab = new URLSearchParams(search).get('tab')
  return `${pathname}${tab && /^[\w-]{1,40}$/.test(tab) ? `?tab=${tab}` : ''}`.slice(0, 200)
}

/** El equipo en corto: «Windows, Chrome · 1440 × 900». */
export function deviceLabel(d: { ua: string; platform?: string; maxTouchPoints?: number; width: number; height: number }): string {
  const ua = d.ua
  // Un iPad se presenta como Mac, pero tiene pantalla táctil
  const ipad = /iPad/.test(ua) || (d.platform === 'MacIntel' && (d.maxTouchPoints ?? 0) > 1)
  const system = ipad ? 'iPad' : /iPhone|iPod/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Linux|CrOS/.test(ua) ? 'Linux' : 'Otro equipo'
  const browser = /Edg(e|A|iOS)?\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : ''
  return `${[system, browser].filter(Boolean).join(', ')} · ${Math.round(d.width)} × ${Math.round(d.height)}`
}
