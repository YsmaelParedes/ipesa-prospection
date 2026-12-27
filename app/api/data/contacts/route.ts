import { withServerTiming } from '@/lib/serverTiming'
import { ensureZone } from '@/lib/zonesServer'
import { NextRequest, NextResponse } from 'next/server'
import { getDb, getStoreMembers, requireStore } from '@/lib/storeContext'
import { isUUID, jsonError, readJson, serverError } from '@/lib/validation'
import { CONTACT_COLUMNS, duplicateContactMessage, linkWhatsAppMessages, parseContact } from '@/lib/contacts'
import { byList, fetchPaged, listLimit } from '@/lib/paged'
import { parsePlanLimitError, planLimitMessage, planLimitResponse, remainingSlots } from '@/lib/planLimits'
import { planOf } from '@/lib/stores'
import { normalizePhone } from '@/lib/phone'
import { isPhoneFilter, type PhoneFilter } from '@/lib/lineType'
import { withContactSearch } from '@/lib/contactSearch'
import { NO_ANSWER_LIMIT, STATUS_CHOICES } from '@/lib/commercial'
import { hasSalesTeam, withOwnerNames } from '@/lib/commercialServer'
import { NO_FOLLOWUP, NO_OWNER, type ContactOrder } from '@/lib/contactList'

const MAX_BULK = 500

const PAGE = 50
/** Columnas para buscar o elegir un contacto (buscador, recordatorios, campañas, bandeja). */
const LITE_COLUMNS = 'id, name, phone, email, company, segment, acquisition_channel, zone, wa_opt_out, line_type, commercial_status'
/** Opciones por filtro como máximo (Zona con 50 zonas elegidas ya es «todas»). */
const MAX_FILTER_VALUES = 50

/** Las opciones elegidas de un filtro (?zone=Puebla&zone=Atlixco), sin repetir ni vacías. */
const paramValues = (sp: URLSearchParams, name: string) =>
  [...new Set(sp.getAll(name).map(v => v.slice(0, 100)).filter(v => v.trim()))].slice(0, MAX_FILTER_VALUES)

/** Cada grupo del filtro Teléfono, para unir varios con «o». */
const LINE_MATCH: Record<PhoneFilter, string> = {
  whatsapp: 'and(phone.not.is.null,line_type.eq.whatsapp)',
  fijo: 'and(phone.not.is.null,line_type.eq.fijo)',
  sin_verificar: 'and(phone.not.is.null,line_type.is.null)',
  sin_telefono: 'phone.is.null',
}

/** El avance que se elige → sus valores en la base («interes» ya no se usa: es Contactado). */
const statusValues = (sp: URLSearchParams) =>
  paramValues(sp, 'status').filter(v => (STATUS_CHOICES as readonly string[]).includes(v))
    .flatMap(v => (v === 'contactado' ? ['contactado', 'interes'] : [v]))

/** «Sin seguimiento»: ya se trabajó y no tiene próxima fecha (los de Número incorrecto van aparte). */
const NO_FOLLOWUP_MATCH = 'and(last_activity_at.not.is.null,next_action_at.is.null,commercial_status.neq.depurar)'

/**
 * GET /api/data/contacts — la base de la tienda, de a poco:
 *  · Lista (Contactos): los primeros 50, o los de ?limit=, con filtros ?q=, ?segment=,
 *    ?channel=, ?zone=, ?status= (avance, o sin_seguimiento), ?line=whatsapp|fijo|sin_verificar|sin_telefono,
 *    ?owner= (me, none o el id de alguien); los seis se pueden repetir para elegir varias
 *    opciones. ?no_answer=1: los que no contestan. ?order=seguimiento|nombre (sin él, los
 *    más recientes primero). Devuelve { contacts, total } y, con ?facets=1, los conteos de
 *    toda la base para los filtros y el equipo (si la tienda reparte clientes).
 *  · Búsqueda rápida: ?q=…&fields=lite&limit=8 (buscador, recordatorios, bandeja); con
 *    ?prefix=1 solo los que empiezan con la primera palabra.
 *  · Duplicado: ?phone=2221234567 → el contacto con ese número, si existe.
 *  · Campañas: ?fields=lite&all=1&line=con_telefono → todos los que tienen teléfono, columnas mínimas.
 *  · Exportar (administradores): ?all=1 con los mismos filtros → todo, con todas las columnas.
 */
async function GETImpl(req: NextRequest) {
  const ctx = await requireStore()
  if (ctx instanceof Response) return ctx

  const sp = req.nextUrl.searchParams
  const lite = sp.get('fields') === 'lite'
  const columns = lite ? LITE_COLUMNS : CONTACT_COLUMNS
  const db = getDb()

  try {
    const phone = sp.get('phone')
    if (phone !== null) {
      const p = normalizePhone(phone)
      if (p.length !== 10) return NextResponse.json({ contacts: [], total: 0 })
      const { data, error } = await db.from('contacts').select(columns).eq('store_id', ctx.storeId).eq('phone', p).limit(1)
      if (error) throw error
      return NextResponse.json({ contacts: data ?? [], total: data?.length ?? 0 })
    }

    // Filtros comunes a la lista y a "todos" (el tipo del constructor de consultas se conserva).
    // Cada uno puede repetirse para elegir varias opciones: ?zone=Puebla&zone=Atlixco
    const filtered = <Q,>(query: Q): Q => {
      let r = query as any
      for (const [param, column] of [['segment', 'segment'], ['channel', 'acquisition_channel'], ['zone', 'zone']] as const) {
        const vs = paramValues(sp, param)
        if (vs.length === 1) r = r.eq(column, vs[0])
        else if (vs.length > 1) r = r.in(column, vs)
      }
      const statuses = statusValues(sp)
      if (paramValues(sp, 'status').includes(NO_FOLLOWUP)) {
        r = r.or([...(statuses.length ? [`commercial_status.in.(${statuses.join(',')})`] : []), NO_FOLLOWUP_MATCH].join(','))
      } else if (statuses.length) r = r.in('commercial_status', statuses)
      if (sp.get('no_answer') === '1') r = r.gte('no_answer_streak', NO_ANSWER_LIMIT)
      const owners = paramValues(sp, 'owner').map(v => (v === 'me' ? ctx.uid : v))
      const people = [...new Set(owners.filter(isUUID))]
      if (owners.includes(NO_OWNER)) r = people.length ? r.or(`owner_id.in.(${people.join(',')}),owner_id.is.null`) : r.is('owner_id', null)
      else if (people.length) r = r.in('owner_id', people)
      const lines = paramValues(sp, 'line')
      const line = lines.length === 1 ? lines[0] : null
      if (line === 'sin_telefono') r = r.is('phone', null)
      else if (line === 'con_telefono') r = r.not('phone', 'is', null)
      else if (line === 'sin_verificar') r = r.not('phone', 'is', null).is('line_type', null)
      else if (isPhoneFilter(line)) r = r.not('phone', 'is', null).eq('line_type', line)
      else if (lines.length > 1) {
        const any = lines.filter(isPhoneFilter).map(l => LINE_MATCH[l])
        if (any.length) r = r.or(any.join(','))
      }
      return withContactSearch(r, sp.get('q'), { prefix: sp.get('prefix') === '1' })
    }

    if (sp.get('all') === '1') {
      // Completo (todas las columnas) solo para exportar: administradores
      if (!lite && !ctx.isAdmin) return jsonError('Solo un administrador puede exportar contactos', 403)
      const contacts = await fetchPaged((from, to) => filtered(db.from('contacts').select(columns).eq('store_id', ctx.storeId))
        .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to), 100000)
      return NextResponse.json({ contacts: lite ? contacts : await withOwnerNames(ctx.storeId, contacts as unknown as Record<string, unknown>[]), total: contacts.length })
    }

    const limit = listLimit(sp, PAGE)
    // ?offset= lo piden las pestañas abiertas desde antes de que ?limit= trajera todo
    const offset = Math.max(0, Math.min(Number(sp.get('offset')) || 0, 1_000_000))
    const order = sp.get('order') as ContactOrder | null
    const sorted = <Q,>(query: Q): Q => {
      let r = query as any
      // El seguimiento más viejo primero (los vencidos); los que no tienen fecha, al final
      if (order === 'seguimiento') r = r.order('next_action_at', { ascending: true, nullsFirst: false })
      if (order === 'nombre') r = r.order('name', { ascending: true })
      return r.order('created_at', { ascending: false }).order('id', { ascending: false })
    }
    const withFacets = sp.get('facets') === '1'
    const [list, facets, members] = await Promise.all([
      sorted(filtered(db.from('contacts').select(columns, { count: 'exact' }).eq('store_id', ctx.storeId)))
        .range(offset, offset + limit - 1),
      withFacets ? db.rpc('contact_facets', { p_store: ctx.storeId }) : Promise.resolve(null),
      withFacets && hasSalesTeam(ctx) ? getStoreMembers(ctx.storeId).catch(() => []) : Promise.resolve([]),
    ])
    if (list.error) throw list.error
    if (facets?.error) throw facets.error
    const rows = (list.data ?? []) as unknown as Record<string, unknown>[]
    return NextResponse.json({
      contacts: lite ? rows : await withOwnerNames(ctx.storeId, rows), total: list.count ?? 0,
      ...(facets ? { facets: facets.data, team: members.filter(m => m.status === 'active').map(m => ({ user_id: m.user_id, name: m.display_name })) } : {}),
    })
  } catch (error) {
    return serverError('GET /api/data/contacts', error, 'Error al obtener contactos')
  }
}

/**
 * POST /api/data/contacts
 *  - Un objeto → crea un contacto.
 *  - { contacts: [...] } → importación masiva (hasta 500 por petición; solo
 *    administrador). Los teléfonos ya registrados se omiten en vez de
 *    fallar todo el lote.
 * En el plan Litro (máximo de contactos) la importación se recorta a los
 * lugares que quedan; la base hace cumplir el límite de todas formas.
 */
export async function POST(req: NextRequest) {
  const ctx = await requireStore({ write: true })
  if (ctx instanceof Response) return ctx

  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const db = getDb()

  if (Array.isArray(body.contacts)) {
    // Importar listas: solo administrador
    if (!ctx.isAdmin) return jsonError('Solo un administrador puede importar contactos', 403)
    const list = body.contacts as unknown[]
    if (list.length === 0 || list.length > MAX_BULK) return jsonError(`Se permiten de 1 a ${MAX_BULK} contactos por petición`)

    const rows: Record<string, unknown>[] = []
    const seen = new Set<string>()
    let invalid = 0
    for (const item of list) {
      const parsed = item && typeof item === 'object' ? parseContact(item as Record<string, unknown>, false, { requirePhone: true }) : null
      if (!parsed || !parsed.ok) { invalid++; continue }
      const phone = parsed.data.phone as string
      if (seen.has(phone)) { invalid++; continue }
      seen.add(phone)
      rows.push({ ...parsed.data, store_id: ctx.storeId })
    }
    if (!rows.length) return NextResponse.json({ inserted: 0, duplicates: 0, invalid })

    // Plan con límite: quitar los que ya existen y recortar a los lugares libres
    const limit = planOf(ctx.plan).maxContacts
    let toInsert = rows
    let duplicates = 0
    let overLimit = 0
    if (limit !== null) {
      const [{ count, error: countError }, { data: existing, error: existingError }] = await Promise.all([
        db.from('contacts').select('id', { count: 'exact', head: true }).eq('store_id', ctx.storeId),
        byList<{ phone: string }>(rows.map(r => r.phone as string), part =>
          db.from('contacts').select('phone').eq('store_id', ctx.storeId).in('phone', part)).then(data => ({ data, error: null }), error => ({ data: null, error })),
      ])
      if (countError || !existing) return serverError('POST /api/data/contacts (bulk)', countError ?? existingError, 'Error al importar contactos')
      const known = new Set(existing.map(e => e.phone))
      const fresh = rows.filter(r => !known.has(r.phone as string))
      duplicates = rows.length - fresh.length
      const free = remainingSlots(limit, count ?? 0) ?? fresh.length
      toInsert = fresh.slice(0, free)
      overLimit = fresh.length - toInsert.length
      if (!toInsert.length) {
        return NextResponse.json({ inserted: 0, duplicates, invalid, overLimit, limitMessage: overLimit ? planLimitMessage('contacts', limit) : undefined })
      }
    }

    const { data, error } = await db
      .from('contacts')
      .upsert(toInsert, { onConflict: 'store_id,phone', ignoreDuplicates: true })
      .select('id, phone')
    if (error) {
      const hit = parsePlanLimitError(error)
      if (hit) return planLimitResponse(hit.kind, hit.limit)
      return serverError('POST /api/data/contacts (bulk)', error, 'Error al importar contactos')
    }

    const inserted = data?.length ?? 0
    if (inserted) await linkWhatsAppMessages(ctx.storeId, data!)
    return NextResponse.json({
      inserted, duplicates: duplicates + toInsert.length - inserted, invalid,
      ...(overLimit ? { overLimit, limitMessage: planLimitMessage('contacts', limit!) } : {}),
    })
  }

  const parsed = parseContact(body)
  if (!parsed.ok) return jsonError(parsed.error)

  // Responsable en el sistema comercial: quien lo da de alta (los importados quedan sin asignar).
  // El administrador puede elegir a otra persona activa del equipo, o dejarlo sin asignar (null).
  let ownerId: string | null = ctx.uid
  if (ctx.isAdmin && 'owner_id' in body && body.owner_id !== ctx.uid) {
    if (body.owner_id === null) ownerId = null
    else if (!isUUID(body.owner_id)) return jsonError('Responsable inválido')
    else {
      const { data: member } = await db.from('store_members').select('user_id')
        .eq('store_id', ctx.storeId).eq('user_id', body.owner_id).eq('status', 'active').maybeSingle()
      if (!member) return jsonError('Esa persona no está activa en el equipo')
      ownerId = body.owner_id
    }
  }
  // Observaciones del alta de prospecto: quedan como primera nota de su historial comercial
  const note = typeof body.note === 'string' ? body.note.trim() : ''
  if (note.length > 2000) return jsonError('Las observaciones exceden 2000 caracteres')
  // Zona escrita con «Otra…»: se agrega a las zonas de la tienda (o se usa la que ya existe)
  if (typeof parsed.data.zone === 'string' && parsed.data.zone.trim()) {
    try { parsed.data.zone = await ensureZone(ctx.storeId, parsed.data.zone) }
    catch (error) { return serverError('POST /api/data/contacts (zona)', error, 'No se pudo guardar la zona') }
  }

  const { data, error } = await db.from('contacts')
    .insert([{ ...parsed.data, store_id: ctx.storeId, owner_id: ownerId, ...(note ? { last_note: note } : {}) }])
    .select(CONTACT_COLUMNS)
  if (error) {
    if (error.code === '23505') return jsonError(duplicateContactMessage(error.message))
    const hit = parsePlanLimitError(error)
    if (hit) return planLimitResponse(hit.kind, hit.limit)
    return serverError('POST /api/data/contacts', error, 'Error al crear contacto')
  }
  await linkWhatsAppMessages(ctx.storeId, data ?? [])
  if (note && data?.[0]) {
    const { error: noteError } = await db.from('commercial_activities')
      .insert({ store_id: ctx.storeId, contact_id: data[0].id, user_id: ctx.uid, kind: 'nota', note })
    if (noteError) console.error('[POST /api/data/contacts] nota inicial', noteError)
  }
  return NextResponse.json(data)
}

// DELETE /api/data/contacts — borrado masivo { ids: string[] }
// Borrar contactos: solo administrador (los vendedores no borran la base)
export async function DELETE(req: NextRequest) {
  const ctx = await requireStore({ admin: true, write: true })
  if (ctx instanceof Response) return ctx

  const body = await readJson(req)
  const ids = body?.ids
  if (!Array.isArray(ids) || ids.length === 0) return jsonError('ids debe ser un array no vacío')
  if (ids.length > MAX_BULK) return jsonError(`Se permite eliminar máximo ${MAX_BULK} contactos a la vez`)
  if (!ids.every(isUUID)) return jsonError('ids inválidos')

  try {
    await byList(ids, part => getDb().from('contacts').delete().eq('store_id', ctx.storeId).in('id', part))
  } catch (error) {
    return serverError('DELETE /api/data/contacts', error, 'Error al eliminar contactos')
  }
  return NextResponse.json({ success: true, deleted: ids.length })
}

export const GET = withServerTiming(GETImpl)
