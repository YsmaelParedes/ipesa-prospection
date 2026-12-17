/**
 * Limpia las direcciones para el sistema comercial (cliente y servidor, sin
 * dependencias). Llegan en dos formas:
 *   · ordenada:  "CALLE, NÚMERO, COLONIA, CP 72830"
 *   · copiada de Google Maps: "Ferretería  4.6(58)Ferretería · Calle 30 Nte. 1403Abierto · Cierra a las 5 p.m. · 221 823 6526"
 */

const HOURS = /(abierto|cerrado|abre|cierra)\b.*$/i
const HOUR_ONLY = /^\d{1,2}(:\d{2})?\s*[ap]\.?\s?m\.?/i
const MAPS_JUNK = /(î.*|\s*sitio web.*|\s*indicaciones.*)$/i
const GLUED_PHONE = /(\+\d{1,3}\s?)?\d{2,3}\s\d{3,4}\s\d{4}$/
const PHONE_ONLY = /^\+?[\d\s().-]{10,}$/

/** Quita el nombre, el giro, el horario y el teléfono del texto copiado de Google Maps. */
export function cleanAddress(raw: string | null | undefined): string {
  const text = (raw ?? '').replace(/\s+/g, ' ').trim()
  if (!text.includes('·')) return text
  // "Nombre 4.6(9)Giro · [📍 ·] Dirección[Horario] · Teléfono"
  return text.split('·').slice(1)
    .map(p => p.replace(MAPS_JUNK, '').replace(HOURS, '').trim().replace(GLUED_PHONE, '').trim())
    .filter(p => /[\p{L}\p{N}]/u.test(p) && !PHONE_ONLY.test(p) && !HOUR_ONLY.test(p))
    .join(', ')
}
