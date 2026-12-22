/** Cuándo se envió una campaña, como se dice. */
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

/** «Hoy», «Ayer» o «18 nov» (con la hora si `time`). */
export function campaignWhen(iso: string, time = false): string {
  const d = new Date(iso)
  const now = new Date()
  const day = dayKey(d) === dayKey(now) ? 'Hoy'
    : dayKey(d) === dayKey(new Date(now.getTime() - 86_400_000)) ? 'Ayer'
      : d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }).replace('.', '')
  return time ? `${day}, ${d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}` : day
}

/** «hoy», «ayer» o «el 18 nov» (para frases: «… llegaste al límite»). */
export function onDay(iso: string): string {
  const w = campaignWhen(iso)
  return w === 'Hoy' || w === 'Ayer' ? w.toLowerCase() : `el ${w}`
}

/** «a partir de las 3:20 p. m.» (hoy) o «a partir del 26 nov, 11:20 a. m.». */
export function fromTime(ms: number): string {
  const d = new Date(ms)
  const time = d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })
  if (dayKey(d) === dayKey(new Date())) return `a partir de las ${time}`
  return `a partir del ${d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '')}, ${time}`
}
