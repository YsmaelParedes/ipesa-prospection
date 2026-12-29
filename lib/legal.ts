import { APP_NAME } from './brand'

/**
 * Datos del responsable para /terminos y /privacidad, y contacto para pedir
 * una invitación. Se configuran con variables de entorno
 * (NEXT_PUBLIC_LEGAL_NAME, NEXT_PUBLIC_LEGAL_ADDRESS, NEXT_PUBLIC_CONTACT_EMAIL,
 * NEXT_PUBLIC_CONTACT_WHATSAPP) para no fijar datos de la empresa en el código.
 * El WhatsApp de ventas sí trae uno por omisión: es público, como los correos.
 * Ambos textos deben revisarse con un abogado antes de vender el servicio.
 */
/**
 * Correos de Matices. Todos llegan al buzón del operador de la plataforma
 * (Cloudflare Email Routing); separarlos permite saber de qué se trata:
 *  · hola: ventas y dudas generales (sitio, redes)
 *  · soporte: tiendas que ya usan Matices (botón Ayuda, respuestas a correos automáticos)
 *  · facturacion: cobros, facturas (CFDI) y cambios de plan
 *  · privacidad: derechos ARCO y borrado de datos (Aviso de privacidad)
 * Los correos automáticos salen de no-responder@mail.matices.app (Resend).
 */
export const EMAILS = {
  hola: 'hola@matices.app',
  soporte: 'soporte@matices.app',
  facturacion: 'facturacion@matices.app',
  privacidad: 'privacidad@matices.app',
} as const
export type EmailKind = keyof typeof EMAILS

export const LEGAL = {
  product: APP_NAME,
  owner: process.env.NEXT_PUBLIC_LEGAL_NAME || `el titular de ${APP_NAME}`,
  address: process.env.NEXT_PUBLIC_LEGAL_ADDRESS || null,
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || EMAILS.hola,
  /** Solo dígitos; 10 dígitos se toman como número de México (52) */
  whatsapp: (process.env.NEXT_PUBLIC_CONTACT_WHATSAPP || '2225209001').replace(/\D/g, '') || null,
  jurisdiction: 'Puebla, Puebla',
  updatedAt: '16 de noviembre de 2026',
}

/** El WhatsApp de ventas para leerlo: «222 520 9001». null si no hay o no es de México. */
export const salesWhatsAppLabel = LEGAL.whatsapp?.length === 10 ? LEGAL.whatsapp.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3') : null

/**
 * Enlaces para escribirnos por WhatsApp o correo (dudas, sucursales adicionales, factura).
 * null si no hay WhatsApp o correo configurado.
 */
export function requestInviteLinks(message = `Hola, me interesa ${APP_NAME} para mi tienda de pinturas.`) {
  const wa = LEGAL.whatsapp ? (LEGAL.whatsapp.length === 10 ? `52${LEGAL.whatsapp}` : LEGAL.whatsapp) : null
  return {
    whatsapp: wa ? `https://wa.me/${wa}?text=${encodeURIComponent(message)}` : null,
    email: LEGAL.email ? `mailto:${LEGAL.email}?subject=${encodeURIComponent(`${APP_NAME} para mi tienda`)}&body=${encodeURIComponent(message)}` : null,
  }
}
