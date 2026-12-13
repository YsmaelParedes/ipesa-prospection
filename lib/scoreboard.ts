/**
 * El marcador del equipo (Reportes › Desempeño y Equipo hoy, Inicio): quién
 * aparece, contra qué meta del equipo se mide y cómo les fue. Funciones puras;
 * los conteos de cada persona son countActivities (lib/commercial).
 */
import {
  EMAIL_RESULT_CHOICES, GOAL_KEYS, RESULTS, RESULT_CHOICES, RESULT_RULES, goalsFor,
  type CallResult, type Goals, type GoalsConfig,
} from './commercial'

type Member = { user_id: string; role: string; status: string }

/**
 * Quién va en el marcador. `team`: el equipo activo sin cuentas de prueba (las
 * opciones del filtro). `people`: a quién se muestra; un vendedor solo se ve a
 * sí mismo; el administrador ve a los elegidos o, sin elegir, a los empleados y
 * a quien tenga actividad en el periodo (`rows`).
 */
export function boardMembers<M extends Member>(members: readonly M[], o: {
  tests: ReadonlySet<string>
  rows: readonly { user_id: string | null }[]
  chosen: ReadonlySet<string> | null
  viewer: { uid: string; isAdmin: boolean }
}): { team: M[]; people: M[] } {
  const team = members.filter(m => m.status === 'active' && !o.tests.has(m.user_id))
  const active = new Set(o.rows.map(r => r.user_id))
  const people = team.filter(m => !o.viewer.isAdmin ? m.user_id === o.viewer.uid
    : o.chosen ? o.chosen.has(m.user_id) : m.role === 'employee' || active.has(m.user_id))
  return { team, people }
}

/** Meta del equipo: la suma de las metas de quienes se están viendo. */
export function teamGoalsOf(cfg: GoalsConfig, people: readonly { user_id: string }[]): Goals {
  const acc = Object.fromEntries(GOAL_KEYS.map(k => [k, 0])) as Goals
  for (const p of people) {
    const g = goalsFor(cfg, p.user_id)
    for (const k of GOAL_KEYS) acc[k] += g[k]
  }
  return acc
}

/** Orden: los resultados que se eligen al registrar y luego los que solo quedan en el historial. */
const ORDER = [...new Set<CallResult>([...RESULT_CHOICES, ...EMAIL_RESULT_CHOICES, ...RESULTS])].filter(r => r !== 'interes')

/**
 * Cómo les fue: cuántas actividades por resultado (sin notas), en el orden en
 * que se eligen. «Interés» ya no se usa y cuenta como Contactado.
 */
export function resultBreakdown(rows: readonly { kind: string; result: string | null }[]): { result: CallResult; label: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const a of rows) {
    if (a.kind === 'nota' || !a.result) continue
    const r = a.result === 'interes' ? 'contactado' : a.result
    counts.set(r, (counts.get(r) ?? 0) + 1)
  }
  return ORDER.map(r => ({ result: r, label: RESULT_RULES[r].label, count: counts.get(r) ?? 0 })).filter(x => x.count > 0)
}
