/**
 * Observaciones (solo servidor): guardarlas con sus fotos, leerlas para el
 * operador, el correo «Ya quedó» y el borrado de las fotos a los 90 días. Las
 * fotos viven en la carpeta privada observation-files y solo se ven por
 * /api/observations/<id>/photos/<n>, que revisa que quien pide sea el operador.
 */
import { randomUUID } from 'node:crypto'
import { APP_NAME } from './brand'
import { emailButton, emailLayout, emailPanel, emailText, emailTitle } from './emailLayout'
import { escapeHtml } from './email'
import {
  KIND_LABELS, MAX_OBSERVATION, MAX_PHOTOS, MAX_PHOTO_BYTES, MIN_OBSERVATION, OBSERVATION_KINDS, OBSERVATION_STATUSES, PHOTO_DAYS, isClosed, textLength,
  type Observation, type ObservationKind, type ObservationStatus,
} from './observations'
import { getDb, type StoreContext } from './storeContext'
import { effectivePlan, isStoreAdminRole, type StoreRole } from './stores'
import { contentMatches } from './whatsappFiles'
import { isUUID } from './validation'

export const OBSERVATION_FILES = 'observation-files'
const files = () => getDb().storage.from(OBSERVATION_FILES)

// ─── Recibir ─────────────────────────────────────────────────────────────────
export type ObservationInput = {
  id: string; kind: ObservationKind; body: string; screen: string; device: string; version: string; photos: Uint8Array[]
}

/** Una sola línea, sin caracteres de control. */
const line = (v: FormDataEntryValue | null, max: number) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : ''

/** Lo que mandó la ventana, revisado. El mensaje de error es para la persona. */
export async function readObservation(form: FormData): Promise<{ ok: true; input: ObservationInput } | { ok: false; error: string }> {
  const fail = (error: string) => ({ ok: false as const, error })
  const id = form.get('id'), kind = form.get('kind'), text = form.get('body')
  if (!isUUID(id)) return fail('No pudimos leer tu observación. Recarga la página e intenta de nuevo.')
  if (!OBSERVATION_KINDS.includes(kind as ObservationKind)) return fail('Elige si algo falla o si tienes una idea')
  // El navegador manda los saltos de línea de un formulario como \r\n
  const body = typeof text === 'string' ? text.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim() : ''
  if (textLength(body) < MIN_OBSERVATION) return fail('Cuéntanos un poco más')
  if (textLength(body) > MAX_OBSERVATION) return fail(`Tu texto es muy largo: el máximo son ${MAX_OBSERVATION.toLocaleString('es-MX')} letras`)

  const sent = form.getAll('photo')
  if (sent.length > MAX_PHOTOS) return fail(`Puedes mandar hasta ${MAX_PHOTOS} fotos`)
  const photos: Uint8Array[] = []
  for (const photo of sent) {
    if (!(photo instanceof File) || photo.size === 0) return fail('Una de las fotos no llegó completa. Quítala y vuelve a agregarla.')
    if (photo.size > MAX_PHOTO_BYTES) return fail('Una de las fotos pesa demasiado. Quítala y vuelve a agregarla.')
    const bytes = new Uint8Array(await photo.arrayBuffer())
    // El navegador siempre la convierte a JPG: cualquier otra cosa no salió de la ventana
    if (!contentMatches('image/jpeg', bytes)) return fail('Una de las fotos no se pudo leer. Quítala y vuelve a agregarla.')
    photos.push(bytes)
  }
  const screen = line(form.get('screen'), 200)
  const version = line(form.get('version'), 20)
  return { ok: true, input: {
    id, kind: kind as ObservationKind, body, photos,
    screen: /^\/[\w\-/.%~]*(\?tab=[\w-]+)?$/.test(screen) ? screen : '',
    device: line(form.get('device'), 120),
    version: /^\d+\.\d+\.\d+$/.test(version) ? version : '',
  } }
}

/** Ya la habíamos recibido (reintentó porque se le fue la conexión). null: no existe. */
export async function observationOwner(id: string): Promise<{ userId: string | null } | null> {
  const { data, error } = await getDb().from('observations').select('user_id').eq('id', id).maybeSingle()
  if (error) throw error
  return data ? { userId: data.user_id as string | null } : null
}

/** Sube las fotos y guarda la observación; si algo falla, no queda nada a medias. */
export async function saveObservation(ctx: StoreContext, input: ObservationInput): Promise<void> {
  const paths = input.photos.map(() => `${ctx.storeId}/${randomUUID()}.jpg`)
  try {
    for (const [i, path] of paths.entries()) {
      const { error } = await files().upload(path, input.photos[i], { contentType: 'image/jpeg' })
      if (error) throw error
    }
    const { error } = await getDb().from('observations').insert({
      id: input.id, store_id: ctx.storeId, user_id: ctx.uid, role: ctx.isAdmin ? 'admin' : 'employee',
      kind: input.kind, body: input.body, screen: input.screen, device: input.device, version: input.version, photos: paths,
    })
    if (error) throw error
  } catch (error) {
    if (paths.length) await files().remove(paths).catch(() => {})
    throw error
  }
}

/** El aviso al celular del operador: qué es, de quién y cómo empieza. */
export function observationPush(o: Pick<ObservationInput, 'id' | 'kind' | 'body'>, author: string, store: string) {
  return {
    title: `${KIND_LABELS[o.kind]} · ${store}`.slice(0, 80),
    body: `${author}: ${o.body.replace(/\s+/g, ' ')}`.slice(0, 160),
    url: `/observaciones?id=${o.id}`,
    tag: `obs-${o.id}`,
  }
}

// ─── Leer ────────────────────────────────────────────────────────────────────
const COLUMNS = 'id, kind, body, status, note, photos, photos_deleted_at, created_at, closed_at, notified_at, role, screen, device, version, stores(id, name, plan, paid_until), users(email, display_name)'

type Row = {
  id: string; kind: ObservationKind; body: string; status: ObservationStatus; note: string
  photos: string[]; photos_deleted_at: string | null; created_at: string; closed_at: string | null; notified_at: string | null
  role: StoreRole; screen: string; device: string; version: string
  stores: { id: string; name: string; plan: string; paid_until: string | null }
  users: { email: string; display_name: string | null } | null
}

function toClient(r: Row): Observation {
  return {
    id: r.id, kind: r.kind, body: r.body, status: r.status, note: r.note,
    photos: r.photos.length, photosDeletedAt: r.photos_deleted_at, createdAt: r.created_at, notifiedAt: r.notified_at,
    author: r.users ? { name: r.users.display_name?.trim() || r.users.email.split('@')[0], email: r.users.email } : null,
    role: isStoreAdminRole(r.role) ? 'admin' : 'employee',
    store: { id: r.stores.id, name: r.stores.name, plan: effectivePlan(r.stores) },
    screen: r.screen, device: r.device, version: r.version,
  }
}

export type ObservationFilter = { status?: ObservationStatus; store?: string; kind?: ObservationKind; limit: number }

export async function listObservations({ status, store, kind, limit }: ObservationFilter) {
  const db = getDb()
  let list = db.from('observations').select(COLUMNS, { count: 'exact' })
  if (status) list = list.eq('status', status)
  if (store) list = list.eq('store_id', store)
  if (kind) list = list.eq('kind', kind)
  const [rows, facets] = await Promise.all([
    list.order('created_at', { ascending: false }).order('id', { ascending: false }).range(0, limit - 1),
    db.rpc('observation_facets', { p_store: store ?? null, p_kind: kind ?? null }),
  ])
  if (rows.error) throw rows.error
  if (facets.error) throw facets.error
  const found = facets.data as { counts: Partial<Record<ObservationStatus, number>>; stores: { id: string; name: string }[] }
  return {
    observations: ((rows.data ?? []) as unknown as Row[]).map(toClient),
    total: rows.count ?? 0,
    counts: Object.fromEntries(OBSERVATION_STATUSES.map(s => [s, found.counts[s] ?? 0])) as Record<ObservationStatus, number>,
    stores: found.stores,
  }
}

async function findRow(id: string): Promise<Row | null> {
  const { data, error } = await getDb().from('observations').select(COLUMNS).eq('id', id).maybeSingle()
  if (error) throw error
  return data as unknown as Row | null
}

export async function getObservation(id: string): Promise<Observation | null> {
  const row = await findRow(id)
  return row && toClient(row)
}

/** Las que siguen en «Nueva»: el número del menú. */
export async function countNew(): Promise<number> {
  const { count, error } = await getDb().from('observations').select('id', { count: 'exact', head: true }).eq('status', 'nueva')
  if (error) throw error
  return count ?? 0
}

/** La foto n (desde 0); null si no existe o ya se borró. */
export async function readPhoto(id: string, n: number): Promise<Blob | null> {
  const row = await findRow(id)
  const path = row?.photos[n]
  if (!path) return null
  const { data, error } = await files().download(path)
  if (error) throw error
  return data
}

// ─── Revisar ─────────────────────────────────────────────────────────────────
/** Cambia el estado o la nota. null si no existe. */
export async function updateObservation(id: string, change: { status?: ObservationStatus; note?: string }): Promise<Observation | null> {
  const row = await findRow(id)
  if (!row) return null
  const { error } = await getDb().from('observations').update({
    ...(change.note !== undefined ? { note: change.note } : {}),
    // De Lista a Descartada el plazo de las fotos sigue contando; si se reabre, empieza de nuevo
    ...(change.status ? { status: change.status, closed_at: isClosed(change.status) ? row.closed_at ?? new Date().toISOString() : null } : {}),
  }).eq('id', id)
  if (error) throw error
  return getObservation(id)
}

/** Aparta el aviso para mandarlo una sola vez, aunque se toque dos veces. false: ya se había mandado. */
export async function claimNotice(id: string): Promise<boolean> {
  const { data, error } = await getDb().from('observations').update({ notified_at: new Date().toISOString() })
    .eq('id', id).eq('status', 'lista').is('notified_at', null).select('id')
  if (error) throw error
  return !!data?.length
}
/** No salió el correo: se puede volver a intentar. */
export async function releaseNotice(id: string): Promise<void> {
  await getDb().from('observations').update({ notified_at: null }).eq('id', id)
}

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', timeZone: 'America/Mexico_City' })

/** El correo «Ya quedó lo que nos contaste» (pura). `extra`: la línea que escribió el operador. */
export function observationDoneEmail(o: Pick<Observation, 'body' | 'createdAt'> & { name: string }, extra: string, link: string) {
  const title = 'Ya quedó lo que nos contaste'
  const firstName = o.name.trim().split(/\s+/)[0]
  const intro = `Hola, ${firstName}. El ${fmtDay(o.createdAt)} nos escribiste:`
  const quote = o.body.length > 600 ? `${o.body.slice(0, 600).trimEnd()}…` : o.body
  const thanks = `${extra ? `${extra}\n\n` : ''}Gracias por avisarnos.`
  const html = emailLayout({
    title, brand: 'matices', preheader: extra || 'Gracias por avisarnos.',
    body: [
      emailTitle(title),
      emailText(intro),
      emailPanel(`<div class="m-text" style="font-size:15px;line-height:24px;color:#2d2d2c">${escapeHtml(quote).replace(/\n/g, '<br>')}</div>`),
      emailText(thanks, 24),
      emailButton(link, `Abrir ${APP_NAME}`),
    ].join('\n'),
    footer: [`Te escribimos porque nos mandaste una observación desde ${APP_NAME}.`],
  })
  return { subject: title, html, text: [intro, '', `«${quote}»`, '', thanks, '', `Abrir ${APP_NAME}: ${link}`].join('\n') }
}

// ─── Limpieza diaria ─────────────────────────────────────────────────────────
/** Borra las fotos de las que llevan 90 días Listas o Descartadas; el texto se queda. Devuelve cuántas observaciones limpió. */
export async function cleanupObservationPhotos(now = Date.now()): Promise<number> {
  const db = getDb()
  const { data, error } = await db.from('observations').select('id, photos')
    .lt('closed_at', new Date(now - PHOTO_DAYS * 86_400_000).toISOString()).neq('photos', '{}').order('closed_at').limit(200)
  if (error) throw error
  let cleaned = 0
  for (const row of (data ?? []) as { id: string; photos: string[] }[]) {
    const { error: removeError } = await files().remove(row.photos)
    if (removeError) throw removeError
    const { error: updateError } = await db.from('observations').update({ photos: [], photos_deleted_at: new Date(now).toISOString() }).eq('id', row.id)
    if (updateError) throw updateError
    cleaned++
  }
  return cleaned
}
