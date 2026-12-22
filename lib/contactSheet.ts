/**
 * Un contacto como renglón de Excel: las columnas de las dos descargas
 * (la copia completa de Configuración y la lista de Contactos) y cómo se
 * importa una hoja (qué columna es cada dato y qué filas entran). Funciones
 * puras: navegador y pruebas (tests/contact-sheet.test.cjs).
 */
import { EMAIL_PATTERN, textMax } from './contactSchema'
import { normalizePhone, sheetPhone } from './phone'
import { PHONE_FILTER_LABELS, phoneKind } from './lineType'
import { statusInfo } from './commercial'
import { dayInZone } from './datetime'
import type { Column, Tone } from './exportTables'

type Row = Record<string, any>

/**
 * Qué descarga: `backup` es la copia de toda la información de la tienda;
 * `list`, la de la pantalla de Contactos, que además lleva el teléfono como lo
 * piden los sistemas de SMS.
 */
export type ContactSheetProfile = 'backup' | 'list'

type ContactColumn = Omit<Column<Row>, 'value'> & {
  /** Solo en una de las descargas. */
  only?: ContactSheetProfile
  /** Cómo se nombra en el aviso de la descarga (si no, el encabezado en minúsculas). */
  say?: string
  value: (c: Row, timezone?: string) => string | number | null | undefined
}

/** Un color por avance, los mismos de la app. */
const STAGE_TONES: Record<string, Tone> = {
  Prospecto: 'info', Contactado: 'info', 'Cotización': 'warn', Cliente: 'ok', 'No interesado': 'muted', 'Número incorrecto': 'danger',
}

/** Las columnas, en el orden en que se descargan. */
const COLUMNS: readonly ContactColumn[] = [
  { header: 'Nombre',         value: c => c.name },
  { header: 'Teléfono',       kind: 'code', value: c => sheetPhone(c.phone) },
  { header: 'Tipo de línea',  value: c => PHONE_FILTER_LABELS[phoneKind(c as { phone: string | null; line_type?: string | null })] },
  { header: 'Para SMS (52+)', kind: 'code', only: 'list', say: 'teléfono para SMS', value: c => (c.phone ? `52${normalizePhone(c.phone)}` : '') },
  { header: 'Correo',         value: c => c.email },
  { header: 'Empresa',        value: c => c.company },
  { header: 'Segmento',       value: c => c.segment },
  { header: 'Canal',          value: c => c.acquisition_channel },
  { header: 'Avance',         tones: STAGE_TONES, value: c => (c.commercial_status ? statusInfo(c.commercial_status).label : '') },
  { header: 'Responsable',    value: c => c.owner_name },
  { header: 'Próxima acción', value: c => (c.next_action_at ? c.next_action : '') },
  { header: 'Fecha próxima',  kind: 'date', value: c => c.next_action_at },
  { header: 'Zona',           value: c => c.zone },
  { header: 'Dirección',      value: c => c.address },
  { header: 'Colonia',        value: c => c.colonia },
  { header: 'C.P.',           kind: 'code', say: 'C.P.', value: c => c.postal_code },
  { header: 'Última nota',    kind: 'note', value: c => c.last_note },
  { header: 'Fecha registro', kind: 'date', say: 'fecha de registro', value: (c, tz) => dayInZone(c.created_at, tz) },
]

const columnsOf = (profile: ContactSheetProfile) => COLUMNS.filter(c => !c.only || c.only === profile)

/** Encabezados de una descarga, en orden. */
export const contactSheetHeaders = (profile: ContactSheetProfile) => columnsOf(profile).map(c => c.header)

/**
 * Las columnas de una descarga (lib/exportSheets arma la hoja). `timezone`: la
 * de la tienda, para que la fecha de registro sea su día (no el de UTC).
 */
export const contactColumns = (opts: { profile: ContactSheetProfile; timezone?: string }): Column<Row>[] =>
  columnsOf(opts.profile).map(({ only: _only, say: _say, value, ...c }) => ({ ...c, value: r => value(r, opts.timezone) }))

/** «nombre, teléfono, …, C.P. y fecha de registro» (lo que lleva una descarga). */
export function contactSheetSummary(profile: ContactSheetProfile): string {
  const names = columnsOf(profile).map(c => c.say ?? c.header.toLowerCase())
  return names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
}

/* ── Importar ─────────────────────────────────────────────────────────────── */

export type ContactImportField = 'name' | 'phone' | 'email' | 'company' | 'address' | 'postal_code' | 'segment' | 'acquisition_channel'

/**
 * Datos que se pueden importar, en el orden del paso «Columnas», y los
 * nombres de columna con que se reconocen (sin acentos ni mayúsculas).
 */
export const CONTACT_IMPORT_FIELDS: readonly { field: ContactImportField; label: string; guesses: string[] }[] = [
  { field: 'name', label: 'Nombre', guesses: ['nombre', 'name', 'cliente', 'razon social'] },
  { field: 'phone', label: 'Teléfono', guesses: ['telefono', 'celular', 'movil', 'phone', 'whatsapp', 'tel'] },
  { field: 'email', label: 'Correo', guesses: ['correo', 'email', 'mail'] },
  { field: 'company', label: 'Empresa', guesses: ['empresa', 'compania', 'negocio'] },
  { field: 'address', label: 'Dirección', guesses: ['direccion', 'domicilio'] },
  { field: 'postal_code', label: 'C.P.', guesses: ['cp', 'c.p.', 'codigo postal'] },
  { field: 'segment', label: 'Segmento', guesses: ['segmento', 'tipo', 'giro'] },
  { field: 'acquisition_channel', label: 'Canal', guesses: ['canal', 'origen', 'fuente'] },
]

/** Los obligatorios para importar. */
export const CONTACT_IMPORT_REQUIRED: readonly ContactImportField[] = ['name', 'phone']

/** Sin acentos ni mayúsculas, espacios simples. */
const norm = (s: unknown) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()

export type ContactMapping = Partial<Record<ContactImportField, string>>

/** Columnas que se parecen a un dato pero no lo son (no se sugieren). */
const NOT_A_FIELD = ['tipo de linea', 'para sms']

/**
 * Qué columna del archivo va a cada dato (sugerencia; la persona la puede
 * cambiar): primero las que se llaman igual, luego las que empiezan igual.
 * Una columna no se usa dos veces, así nuestra propia descarga se vuelve a
 * subir sin confundir «Tipo de línea» con el segmento.
 */
export function guessContactMapping(headers: string[]): ContactMapping {
  const out: ContactMapping = {}
  const used = new Set<string>()
  const candidates = headers.filter(h => norm(h) && !NOT_A_FIELD.some(x => norm(h).startsWith(x)))
  for (const exact of [true, false]) {
    for (const { field, guesses } of CONTACT_IMPORT_FIELDS) {
      if (out[field]) continue
      const hit = guesses.map(g => candidates.find(h => !used.has(h) && (exact ? norm(h) === g : norm(h).startsWith(g)))).find(Boolean)
      if (hit) { out[field] = hit; used.add(hit) }
    }
  }
  return out
}

export type ContactImport = {
  /** Listos para mandar al servidor. */
  valid: Record<string, string>[]
  /** Con teléfono que no es de 10 dígitos (o sin teléfono). */
  invalid: number
  noName: number
  /** Correos mal escritos: el contacto se importa sin correo. */
  badEmail: number
}

/**
 * De las filas del archivo a lo que se importa. Cada contacto necesita nombre
 * y un teléfono de 10 dígitos; lo que el servidor rechazaría se arregla aquí
 * para no perder el contacto: un correo mal escrito se omite, los textos
 * largos se recortan y el C.P. queda en 5 dígitos.
 */
export function buildContactImport(rows: Record<string, unknown>[], mapping: ContactMapping): ContactImport {
  let invalid = 0, noName = 0, badEmail = 0
  const valid: Record<string, string>[] = []
  for (const row of rows) {
    const contact: Record<string, string> = {}
    for (const { field } of CONTACT_IMPORT_FIELDS) {
      const src = mapping[field]
      if (src && row[src] !== undefined) contact[field] = String(row[src]).trim()
    }
    if (!contact.name?.trim()) { noName++; continue }
    const raw = contact.phone || ''
    const phone = normalizePhone(raw)
    if (!raw || phone.length !== 10) { invalid++; continue }
    contact.phone = phone
    if (contact.email && !EMAIL_PATTERN.test(contact.email)) { contact.email = ''; badEmail++ }
    for (const { field } of CONTACT_IMPORT_FIELDS) {
      const max = field === 'phone' || field === 'postal_code' ? undefined : textMax(field)
      if (max !== undefined && typeof contact[field] === 'string') contact[field] = contact[field].slice(0, max)
    }
    if (contact.postal_code) contact.postal_code = contact.postal_code.replace(/\D/g, '').slice(0, 5)
    valid.push(contact)
  }
  return { valid, invalid, noName, badEmail }
}
