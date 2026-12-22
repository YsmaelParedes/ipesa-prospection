/**
 * Tipos y textos compartidos del historial de campañas de WhatsApp
 * (cliente y servidor; sin dependencias de Node).
 */

/** Por qué no se entregó un mensaje, agrupado en motivos que se pueden explicar. */
export type FailureKind =
  | 'no_whatsapp'      // 131026: sin WhatsApp o sin aceptar los términos nuevos
  | 'marketing_limit'  // 131049: tope de mensajes de marketing por persona (temporal)
  | 'opt_out'          // 131050: pidió no recibir marketing
  | 'rate_limit'       // 131056 / 130429: demasiado rápido
  | 'quality'          // 131048 / 131031 / 368 / 131064: número o cuenta restringidos por Meta
  | 'template'         // variables, imagen o plantilla inválidas
  | 'token'            // el acceso a WhatsApp venció
  | 'other'

export type FailureKindInfo = {
  title: string
  hint: string
  /** ¿Tiene sentido volver a intentarlo más tarde sin cambiar nada? */
  retry: boolean
}

export const FAILURE_KINDS: Record<FailureKind, FailureKindInfo> = {
  no_whatsapp: {
    title: 'Sin WhatsApp o sin aceptar los términos nuevos',
    hint: 'Suele ser un teléfono fijo o una línea sin WhatsApp (a veces, alguien que aún no acepta los términos nuevos). Mientras Meta lo siga reportando así, ya no se le envían campañas; si necesitas contactarlo, llámale.',
    retry: false,
  },
  marketing_limit: {
    title: 'Límite de marketing de Meta por persona',
    hint: 'Es temporal: Meta no entrega marketing a quien ya recibió muchos mensajes. Meta pide esperar al menos 24 h antes de reenviárselo (la app lo omite ese tiempo).',
    retry: true,
  },
  opt_out: {
    title: 'Pidió no recibir mensajes de marketing',
    hint: 'Respeta su decisión: no se le deben mandar más campañas.',
    retry: false,
  },
  rate_limit: {
    title: 'Meta pidió esperar entre envíos',
    hint: 'Fue por la velocidad del envío. Se puede reintentar en unos minutos.',
    retry: true,
  },
  quality: {
    title: 'Meta restringió el número o la cuenta',
    hint: 'Suele deberse a bloqueos o reportes de spam. Revisa la calidad y los avisos en el administrador de WhatsApp de Meta antes de volver a enviar.',
    retry: false,
  },
  template: {
    title: 'Problema con la plantilla',
    hint: 'Meta rechazó las variables, la imagen o la plantilla. Revísala antes de volver a enviar.',
    retry: false,
  },
  token: {
    title: 'El acceso a WhatsApp venció',
    hint: 'Hay que renovar la conexión en Configuración → WhatsApp.',
    retry: false,
  },
  other: {
    title: 'Otro motivo',
    hint: '',
    retry: false,
  },
}

/** Estado simplificado de un mensaje de campaña. */
export type CampaignBucket = 'read' | 'delivered' | 'pending' | 'failed'

export type CampaignSummary = {
  /** `${plantilla}.${inicio en ms}` (y `.${envío}` si se registró el envío) — identifica una campaña. */
  id: string
  template: string
  /** A quién se mandó (p. ej. el segmento); null en envíos anteriores a que se guardara. */
  label: string | null
  startedAt: string
  endedAt: string
  total: number
  read: number
  delivered: number
  /** Enviados, pero Meta aún no confirma la entrega. */
  pending: number
  failed: number
  /** Personas que escribieron dentro de las 72 h siguientes al envío. */
  replied: number
  /** Les llegó y lo leyeron o respondieron (quien responde lo leyó aunque no mande la palomita azul). */
  seen: number
  failures: { kind: FailureKind; count: number }[]
}

export type CampaignRecipient = {
  phone: string
  contactId: string | null
  name: string | null
  segment: string | null
  bucket: CampaignBucket
  sentAt: string
  updatedAt: string
  kind: FailureKind | null
  error: string | null
  replied: boolean
  /** Lo primero que escribió después del envío (texto; vacío si mandó una foto o audio). */
  reply: string | null
  /** Veces que ya había fallado por el mismo motivo antes de esta campaña. */
  previousFailures: number
  lastFailedAt: string | null
  /** Ya recibió la misma plantilla en un envío posterior (p. ej. un reintento). */
  receivedLater: boolean
  /** Veces que se le intentó mandar dentro de esta campaña (varias personas del equipo pudieron enviar a la vez). */
  attempts: number
}

export type CampaignDetail = CampaignSummary & { recipients: CampaignRecipient[] }

/** Por qué no le llegó, en pocas palabras (Resultados y su Excel). */
const FAIL_SHORT: Record<FailureKind, string> = {
  no_whatsapp: 'No tiene WhatsApp',
  marketing_limit: 'WhatsApp pidió esperar antes de mandarle otra',
  opt_out: 'Pidió no recibir mensajes',
  rate_limit: 'WhatsApp pidió esperar entre envíos',
  quality: 'WhatsApp restringió el número',
  template: 'Problema con la plantilla',
  token: 'Se venció la conexión con WhatsApp',
  other: 'No se pudo entregar',
}

/**
 * El motivo de un mensaje que no llegó. Uno sin clasificar: el texto guardado
 * si está en español; si WhatsApp lo mandó en inglés, en palabras sencillas.
 */
export function failReason({ kind, error }: Pick<CampaignRecipient, 'kind' | 'error'>): string {
  if (kind && kind !== 'other') return FAIL_SHORT[kind]
  if (!error || !kind) return FAIL_SHORT.other
  if (/experiment/i.test(error)) return 'WhatsApp no se lo entregó: su número está en una prueba de WhatsApp'
  if (/\b(failed|message|user|unable|the|not)\b/i.test(error) && !/[áéíóúñ¿]/i.test(error)) return FAIL_SHORT.other
  return error
}

/** Pausa máxima entre mensajes de una misma campaña (si pasa más, es otra campaña). */
export const BATCH_GAP_MS = 30 * 60 * 1000
/** Una respuesta cuenta si llega dentro de este tiempo después del envío. */
export const REPLY_WINDOW_MS = 72 * 60 * 60 * 1000

export const campaignIdOf = (template: string, startMs: number, sendId?: string | null) =>
  sendId ? `${template}.${startMs}.${sendId}` : `${template}.${startMs}`

/** sendId: el envío registrado (uno por segmento); sin él, la campaña se arma por cercanía en el tiempo. */
export function parseCampaignId(id: string): { template: string; startMs: number; sendId: string | null } | null {
  const m = /^([a-z0-9_]{1,512})\.(\d{10,14})(?:\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))?$/.exec(id)
  return m ? { template: m[1], startMs: Number(m[2]), sendId: m[3] ?? null } : null
}

/**
 * El nombre corto de un envío a partir de una lista de nombres: hasta tres se
 * nombran todos («Pintores, Hogar y Hoteles»); con más, los dos primeros y
 * cuántos faltan («Pintores, Hogar y 2 más»). Es el formato de Campañas y de Contactos.
 */
export function shortNames(names: string[]): string {
  if (names.length < 2) return names[0] ?? ''
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
  return `${names[0]}, ${names[1]} y ${names.length - 2} más`
}

/**
 * Nombre de un envío desde Contactos, a partir de los segmentos de los contactos
 * elegidos, del más común al menos: «Ferreterías», «Ferreterías y Pintores»,
 * «Ferreterías, Pintores y Hogar» o «Ferreterías, Pintores y 2 más».
 */
export function campaignLabelFor(segments: (string | null | undefined)[]): string {
  const counts = new Map<string, number>()
  for (const s of segments) {
    const name = (s ?? '').trim() || 'Sin segmento'
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  const names = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).map(([n]) => n)
  return shortNames(names) || 'Sin segmento'
}

// ── Resultados por persona ───────────────────────────────────────────────────

/**
 * Cómo le fue a cada número con las campañas. Se decide en este orden:
 * dado de baja → sin WhatsApp → respondió → estado de su último mensaje.
 */
export type PersonState =
  | 'replied'      // escribió dentro de las 72 h siguientes a alguna campaña
  | 'read'
  | 'delivered'
  | 'pending'      // Meta aún no confirma la entrega
  | 'meta_limit'   // Meta no lo entregó por un límite temporal (se puede reintentar)
  | 'failed'       // no le llegó por otro motivo
  | 'no_whatsapp'  // lo último que dijo Meta es que no tiene WhatsApp: ya no se le envía
  | 'opt_out'      // pidió no recibir campañas

/** Solo se toman en cuenta los mensajes del último año. */
export const PEOPLE_WINDOW_DAYS = 365

export type CampaignPerson = {
  phone: string
  contactId: string | null
  name: string | null
  segment: string | null
  state: PersonState
  /** Plantillas que se le han mandado en el periodo. */
  sends: number
  lastTemplate: string
  lastSentAt: string
  lastUpdatedAt: string
  repliedAt: string | null
  /** Motivo del último fallo, tal como lo guardó la app. */
  error: string | null
  /** Veces seguidas que Meta respondió que no tiene WhatsApp (solo en 'no_whatsapp'). */
  noWhatsAppFailures: number
  lastFailedAt: string | null
}

/** Lo último que Meta respondió sobre un número sin WhatsApp. */
export type NoWhatsApp = { failures: number; lastFailedAt: string }
