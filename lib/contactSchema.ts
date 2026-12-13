/**
 * Los datos editables de un contacto y sus límites (lista blanca + validación
 * del servidor). Sin dependencias del servidor: el navegador lo usa para
 * preparar una importación con los mismos largos y la misma regla de correo.
 */
import type { Schema } from './validation'
import { PRIORITIES } from './commercial'
import { LINE_TYPES } from './lineType'

/** Un correo con forma válida (texto@dominio.algo). */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Columnas editables de `contacts`. */
export const CONTACT_SCHEMA: Schema = {
  name:                { type: 'text', max: 200, required: true, label: 'Nombre' },
  // Sin teléfono = "Para visita" (entonces la dirección es obligatoria)
  phone:               { type: 'text', max: 30,  nullable: true, label: 'Teléfono' },
  email:               { type: 'text', max: 254, label: 'Correo', pattern: new RegExp(`^$|${EMAIL_PATTERN.source}`) },
  company:             { type: 'text', max: 200, nullable: true, label: 'Empresa' },
  address:             { type: 'text', max: 500, nullable: true, label: 'Dirección' },
  postal_code:         { type: 'text', max: 10,  nullable: true, label: 'C.P.' },
  colonia:             { type: 'text', max: 120, nullable: true, label: 'Colonia' },
  zone:                { type: 'text', max: 60,  nullable: true, label: 'Zona' },
  // null = sin verificar; WhatsApp lo marca solo al escribir o recibir mensajes
  line_type:           { type: 'enum', values: LINE_TYPES, nullable: true, label: 'Tipo de línea' },
  priority:            { type: 'enum', values: PRIORITIES, label: 'Prioridad' },
  potential_monthly:   { type: 'number', min: 0, max: 1_000_000_000, nullable: true, label: 'Potencial mensual' },
  origin:              { type: 'text', max: 60, nullable: true, label: 'Origen' },
  segment:             { type: 'text', max: 100, nullable: true, label: 'Segmento' },
  acquisition_channel: { type: 'text', max: 100, label: 'Canal' },
}

/** Largo máximo de un dato de texto del contacto (undefined si no es texto). */
export function textMax(field: string): number | undefined {
  const spec = CONTACT_SCHEMA[field]
  return spec?.type === 'text' ? spec.max : undefined
}
