/**
 * Fechas de Correo que dependen de la zona de la tienda (solo servidor): la
 * respuesta automática empieza a las 00:00 de su primer día y termina a las
 * 23:59 del último, en la hora de la tienda.
 */
import { zonedIso } from '../datetime'

export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/** El instante en que empieza (o termina) el día AAAA-MM-DD en la zona `tz`. */
export function zonedDayBoundary(day: string, tz: string, end = false): Date {
  const [y, m, d] = day.split('-').map(Number)
  const wall = Date.UTC(y, m - 1, d, end ? 23 : 0, end ? 59 : 0, end ? 59 : 0)
  // La diferencia entre la hora de pared y la hora en la zona da el desfase (dos vueltas por el horario de verano)
  let t = wall
  for (let i = 0; i < 2; i++) {
    const seen = Date.parse(`${zonedIso(new Date(t), tz)}Z`)
    t += wall - seen
  }
  return new Date(t)
}

/** El día (AAAA-MM-DD) de un instante en la zona `tz`. */
export const dayOf = (date: Date, tz: string) => zonedIso(date, tz).slice(0, 10)
