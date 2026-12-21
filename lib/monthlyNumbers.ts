/**
 * Los números del Inicio, mes por mes: Ventas, Cotizaciones, Llamadas
 * efectivas y Contactos efectivos. La base los manda por mes y por persona
 * (función monthly_activity); aquí se suman para quien se esté viendo y se
 * comparan. Funciones puras, para el navegador y el servidor.
 */
import { MESES, MESES_LARGOS } from './datetime'
import { addMonths, startOfMonth } from './commercial'

/** Cuántos meses enseña la gráfica. */
export const MONTHS_SHOWN = 12
/** Una tienda que empezó hace poco ve al menos estos (los de antes salen vacíos). */
export const MONTHS_MIN = 6

const KEYS = ['sold', 'sales', 'quoted', 'quotes', 'calls', 'effectiveCalls', 'effective'] as const
/** `sold` y `quoted` van en pesos; lo demás son cuentas. */
export type MonthNumbers = Record<typeof KEYS[number], number>
/** Lo de una persona en un mes (AAAA-MM). `user` null: ya no tiene cuenta. */
export type MonthRow = MonthNumbers & { month: string; user: string | null }

/** Las cuatro tarjetas; cada una es también lo que dibuja la gráfica. */
export const METRICS = ['sold', 'quotes', 'effectiveCalls', 'effective'] as const
export type Metric = typeof METRICS[number]

/** Los últimos `length` meses (AAAA-MM), del más viejo al de hoy. */
export function lastMonths(today: string, length: number): string[] {
  const first = startOfMonth(today)
  return Array.from({ length }, (_, i) => addMonths(first, i - length + 1).slice(0, 7))
}

/** Suma los renglones; con `user`, solo los de esa persona. */
export function addUp(rows: readonly MonthRow[], user: string | null = null): MonthNumbers {
  const total = Object.fromEntries(KEYS.map(k => [k, 0])) as MonthNumbers
  for (const r of rows) if (user === null || r.user === user) for (const k of KEYS) total[k] += Number(r[k]) || 0
  return total
}

/** Los totales de cada mes de la lista, en ese orden. */
export const byMonth = (rows: readonly MonthRow[], months: readonly string[], user: string | null = null): MonthNumbers[] =>
  months.map(month => addUp(rows.filter(r => r.month === month), user))

/**
 * Los meses que se dibujan: desde el primero con algo registrado, sin bajar de
 * MONTHS_MIN. Así una tienda nueva no ve medio año de columnas vacías.
 */
export function shownMonths(rows: readonly MonthRow[], months: readonly string[]): string[] {
  const started = months.findIndex(m => rows.some(r => r.month === m))
  const latest = Math.max(0, months.length - MONTHS_MIN)
  return months.slice(started < 0 ? latest : Math.min(started, latest))
}

/** Cómo va contra lo anterior. `pct` null: antes no hubo nada con qué comparar. */
export type Change = { dir: 'up' | 'down' | 'same'; pct: number | null }
export function changeOf(now: number, before: number): Change {
  if (!before) return { dir: now > 0 ? 'up' : 'same', pct: null }
  if (now === before) return { dir: 'same', pct: 0 }
  // Una diferencia chica se dice como 1 %, no como «0 %» con flecha
  return { dir: now > before ? 'up' : 'down', pct: Math.max(1, Math.round((Math.abs(now - before) / before) * 100)) }
}

const monthIndex = (month: string) => Number(month.slice(5, 7)) - 1
/** «dic» */
export const monthShort = (month: string) => MESES[monthIndex(month)]
/** «diciembre» */
export const monthName = (month: string) => MESES_LARGOS[monthIndex(month)]
/** «Diciembre 2026» */
export function monthTitle(month: string): string {
  const name = monthName(month)
  return `${name[0].toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`
}
/** «1 al 21 nov»; el día 1, «1 nov». */
export function daysLabel(from: string, to: string): string {
  const a = Number(from.slice(8, 10)), b = Number(to.slice(8, 10))
  return `${a === b ? a : `${a} al ${b}`} ${monthShort(from)}`
}

export const count = (n: number) => Math.round(n).toLocaleString('es-MX')
export const pesos = (n: number) => `$${count(n)}`
/** «$486 mil», «$1.24 M»: para donde no cabe el número completo. */
export function shortPesos(n: number): string {
  if (n >= 999_500) return `$${(n / 1_000_000).toLocaleString('es-MX', { maximumFractionDigits: n < 9_995_000 ? 2 : 1 })} M`
  if (n >= 9_950) return `$${Math.round(n / 1_000)} mil`
  if (n >= 1_000) return `$${(n / 1_000).toLocaleString('es-MX', { maximumFractionDigits: 1 })} mil`
  return pesos(n)
}
/** «1 venta», «38 ventas» */
export const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`

export const METRIC_INFO: Record<Metric, { label: string; short: string; noun: string }> = {
  sold:           { label: 'Ventas', short: 'Ventas', noun: 'Lo vendido cada mes' },
  quotes:         { label: 'Cotizaciones', short: 'Cotizaciones', noun: 'Cotizaciones enviadas' },
  effectiveCalls: { label: 'Llamadas efectivas', short: 'Llamadas', noun: 'Llamadas en las que hubo plática' },
  effective:      { label: 'Contactos efectivos', short: 'Contactos', noun: 'Pláticas por cualquier medio' },
}

/** El número de un mes, escrito: completo, corto (sobre la columna) y lo que lo explica. */
export function metricText(metric: Metric, n: MonthNumbers): { full: string; short: string; sub: string; more: string } {
  const value = n[metric]
  const others = n.effective - n.effectiveCalls
  switch (metric) {
    case 'sold': {
      const sales = plural(n.sales, 'venta', 'ventas')
      return {
        full: pesos(value), short: shortPesos(value), sub: n.sales ? sales : 'Sin ventas',
        more: n.sales > 1 ? `${sales} · promedio ${pesos(n.sold / n.sales)}` : n.sales ? sales : 'Sin ventas',
      }
    }
    case 'quotes': return {
      full: count(value), short: count(value),
      sub: n.quoted ? `${shortPesos(n.quoted)} cotizados` : value ? 'Sin monto' : 'Sin cotizaciones',
      more: n.quoted ? `${pesos(n.quoted)} cotizados` : value ? 'Sin monto' : 'Sin cotizaciones',
    }
    case 'effectiveCalls': return {
      full: count(value), short: count(value),
      sub: n.calls ? `${Math.round((value / n.calls) * 100)} % de ${count(n.calls)} ${n.calls === 1 ? 'hecha' : 'hechas'}` : 'Sin llamadas',
      more: n.calls ? `de ${plural(n.calls, 'llamada hecha', 'llamadas hechas')}` : 'Sin llamadas',
    }
    case 'effective': return {
      full: count(value), short: count(value),
      sub: others ? `${count(others)} por ${others === 1 ? 'otro medio' : 'otros medios'}` : value ? 'Todos por llamada' : 'Sin pláticas',
      more: value ? `${count(n.effectiveCalls)} en llamada · ${count(others)} por otros medios` : 'Sin pláticas',
    }
  }
}
