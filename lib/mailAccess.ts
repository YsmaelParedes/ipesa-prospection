/**
 * Quién ve la sección Correo y con qué cuenta puede conectarse. Se usa en el
 * servidor (rutas de /api/email) y en el navegador (menú, pantalla de
 * conectar): el navegador solo decide qué se muestra, el servidor lo vuelve a
 * revisar en cada ruta.
 *
 * Correo viene en el plan Cubeta. Mientras se prueba, solo lo ven las tiendas
 * marcadas con stores.mail_pilot (IPESA y Prueba). Gmail, además, queda solo
 * para esas tiendas hasta que Google apruebe el permiso de Gmail: sin esa
 * aprobación cada cuenta cuenta para el tope de 100 usuarios, que no se
 * reinicia nunca.
 */
import { planOf } from './stores'

/** Correo para todas las tiendas con Cubeta (cambiar a true cuando termine la prueba). */
export const MAIL_OPEN_TO_ALL = false
/** Gmail para todas (cambiar a true cuando Google apruebe el permiso gmail.modify). */
export const GMAIL_OPEN_TO_ALL = false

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

export const PROVIDER_LABEL: Record<MailProvider, string> = { google: 'Gmail', microsoft: 'Outlook' }
