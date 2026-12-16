/**
 * Quién ve la sección Correo y con qué cuenta puede conectarse. Se usa en el
 * servidor (rutas de /api/email) y en el navegador (menú, pantalla de
 * conectar): el navegador solo decide qué se muestra, el servidor lo vuelve a
 * revisar en cada ruta.
 *
 * Correo viene en el plan Cubeta, para todas las tiendas (desde la 2.2.0).
 * Outlook, abierto; Gmail queda solo para las tiendas marcadas con
 * stores.mail_pilot hasta que Google apruebe el permiso de Gmail: sin esa
 * aprobación cada cuenta cuenta para el tope de 100 usuarios, que no se
 * reinicia nunca. El sitio público toma sus textos de estas mismas banderas
 * (app/inicio/correo/availability.ts).
 */
import { planOf } from './stores'

/** Correo para todas las tiendas con Cubeta (en false, solo las de stores.mail_pilot). */
export const MAIL_OPEN_TO_ALL: boolean = true
/** Gmail para todas (cambiar a true cuando Google apruebe el permiso gmail.modify). */
export const GMAIL_OPEN_TO_ALL: boolean = false

export type MailProvider = 'google' | 'microsoft'

export type MailAccess = {
  /** La sección Correo se ve en el menú y funciona. */
  section: boolean
  /** Se puede conectar una cuenta de Gmail. */
  google: boolean
  /** Se puede conectar una cuenta de Outlook. */
  microsoft: boolean
}

export function mailAccess(store: { plan: string; mail_pilot?: boolean | null }): MailAccess {
  const pilot = !!store.mail_pilot
  const section = planOf(store.plan).mail && (MAIL_OPEN_TO_ALL || pilot)
  return { section, google: section && (GMAIL_OPEN_TO_ALL || pilot), microsoft: section }
}

/**
 * ¿Las cotizaciones por correo salen siempre de la cuenta conectada? Sí donde
 * cualquiera puede conectar la suya. Mientras la tienda no pueda usar Gmail,
 * quien no tiene cuenta conectada las manda desde Matices, como en Litro: si
 * no, quien usa Gmail se quedaría sin poder enviarlas.
 */
export const quotesNeedAccount = (access: MailAccess): boolean => access.section && access.google && access.microsoft

/** Para quien todavía no tiene Correo: con qué cuentas funciona hoy. */
export const GMAIL_SOON_NOTE = GMAIL_OPEN_TO_ALL ? '' : 'Hoy funciona con Outlook; Gmail, muy pronto.'

export const PROVIDER_LABEL: Record<MailProvider, string> = { google: 'Gmail', microsoft: 'Outlook' }
