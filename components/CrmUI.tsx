'use client'

import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search, TrendingDown, TrendingUp, UserRound } from 'lucide-react'

/* ── Helpers visuales compartidos entre todas las páginas V2 ── */

// Avatares: tonos del remolino del logo, oscurecidos para que las iniciales
// blancas se lean bien
const PALETTE = ['#E50A26', '#C9116F', '#00839C', '#1E7A3C', '#273DC5', '#861456', '#0F7462', '#2D2D2C']

/* Paleta para chips dinámicos: fondo suave + texto legible (tokens: cambian en modo oscuro) */
const CHIP_PALETTES = [
  { bg: 'var(--brand-soft)',     color: 'var(--brand-strong)' },     // rojo de marca
  { bg: 'var(--c-magenta-soft)', color: 'var(--c-magenta-ink)' },    // magenta
  { bg: 'var(--c-cyan-soft)',    color: 'var(--c-cyan-ink)' },       // cian
  { bg: 'var(--c-teal-soft)',    color: 'var(--c-teal-ink)' },       // turquesa
  { bg: 'var(--c-green-soft)',   color: 'var(--c-green-ink)' },      // verde
  { bg: 'var(--c-lime-soft)',    color: 'var(--c-lime-ink)' },       // lima
  { bg: 'var(--warning-soft)',   color: 'var(--warning)' },          // amarillo
  { bg: 'var(--c-blue-soft)',    color: 'var(--c-blue-ink)' },       // azul
  { bg: 'var(--c-purple-soft)',  color: 'var(--c-purple-ink)' },     // morado
]

/** Color determinístico a partir del string del valor */
function hashChip(value: string) {
  let h = 5381
  for (let i = 0; i < value.length; i++) h = ((h << 5) + h) ^ value.charCodeAt(i)
  return CHIP_PALETTES[Math.abs(h) % CHIP_PALETTES.length]
}

/** Normaliza un string para comparación flexible: minúsculas, sin acentos, sin espacios extra */
function norm(s: string) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
}

export function initials(name: string) {
  // Primera letra/dígito de cada palabra: ignora emojis y símbolos (los
  // nombres de perfil de WhatsApp suelen traerlos) y no corta pares sustitutos.
  return (name || '')
    .replace(/^(Arq\.|Ing\.|Mtro\.|Mtra\.|Dr[a]?\.|Lic\.|Sr[a]?\.)\s*/i, '')
    .split(/\s+/)
    .map(w => w.match(/[\p{L}\p{N}]/u)?.[0] ?? '')
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?'
}

export function Avatar({ name, color, size = 32 }: { name: string; color?: string; size?: number }) {
  const hue = color || PALETTE[(name || '').charCodeAt(0) % PALETTE.length]
  return (
    <div
      className="avatar"
      style={{ width: size, height: size, fontSize: size * 0.38, background: hue, color: '#fff', borderRadius: '50%', display: 'grid', placeItems: 'center', fontWeight: 700, flexShrink: 0 }}
    >
      {initials(name)}
    </div>
  )
}

/* Chip de canal ── mapea a clase CSS, fallback a color determinístico */
export function CanalChip({ value, small }: { value: string; small?: boolean }) {
  const CANAL_MAP: Array<[string[], string]> = [
    [['redes sociales', 'redes', 'instagram', 'facebook', 'tiktok'], 'chip-redes'],
    [['referido', 'referral', 'recomendado'], 'chip-referido'],
    [['visita a tienda', 'visita directa', 'visita', 'tienda', 'mostrador'], 'chip-tienda'],
    [['whatsapp', 'whats app', 'wsp'], 'chip-whatsapp'],
    [['campaña pagada', 'campana pagada', 'publicidad', 'ads', 'anuncio'], 'chip-campana'],
    [['otro', 'otros', 'other'], 'chip-otro'],
  ]
  const n = norm(value)
  const found = CANAL_MAP.find(([keys]) => keys.some(k => n.includes(k)))
  const smallStyle = small ? { fontSize: 11, padding: '3px 8px' } : undefined
  if (found) {
    return (
      <span className={`chip ${found[1]}`} style={smallStyle} title={value}>
        <span className="chip-dot"></span><span className="chip-text">{value}</span>
      </span>
    )
  }
  const { bg, color } = hashChip(value)
  return (
    <span className="chip" style={{ ...smallStyle, background: bg, color }} title={value}>
      <span className="chip-dot"></span><span className="chip-text">{value}</span>
    </span>
  )
}

/* Chip de etapa (demo del sitio) */
export function EstadoChip({ value, small }: { value: string; small?: boolean }) {
  const ESTADO_MAP: Array<[string[], string]> = [
    [['nuevo'], 'chip-nuevo'],
    [['seguimiento', 'contactado', 'en proceso'], 'chip-seguimiento'],
    [['cotizado', 'propuesta', 'cotizacion'], 'chip-cotizado'],
    [['cerrado', 'ganado', 'vendido'], 'chip-cerrado'],
    [['perdido', 'cancelado', 'rechazado'], 'chip-perdido'],
  ]
  const n = norm(value)
  const found = ESTADO_MAP.find(([keys]) => keys.some(k => n.includes(k)))
  const smallStyle = small ? { fontSize: 11, padding: '3px 8px' } : undefined
  if (found) {
    return (
      <span className={`chip ${found[1]}`} style={smallStyle} title={value}>
        <span className="chip-dot"></span><span className="chip-text">{value}</span>
      </span>
    )
  }
  const { bg, color } = hashChip(value)
  return (
    <span className="chip" style={{ ...smallStyle, background: bg, color }} title={value}>
      <span className="chip-dot"></span><span className="chip-text">{value}</span>
    </span>
  )
}

/* Chip de segmento */
export function SegmentoChip({ value, small }: { value: string; small?: boolean }) {
  const SEG_MAP: Array<[string[], string]> = [
    [['residencial', 'hogar', 'casa', 'particular'], 'chip-residencial'],
    [['comercial', 'empresa', 'negocio'], 'chip-comercial'],
    [['constructora', 'constructor', 'contratista', 'obra'], 'chip-constructora'],
    [['arquitecto', 'disenador', 'diseñador', 'arq'], 'chip-arq-dis'],
  ]
  const n = norm(value)
  const found = SEG_MAP.find(([keys]) => keys.some(k => n.includes(k)))
  const smallStyle = small ? { fontSize: 11, padding: '3px 8px' } : undefined
  if (found) {
    return (
      <span className={`chip ${found[1]}`} style={smallStyle} title={value}>
        <span className="chip-dot"></span><span className="chip-text">{value}</span>
      </span>
    )
  }
  const { bg, color } = hashChip(value)
  return (
    <span className="chip" style={{ ...smallStyle, background: bg, color }} title={value}>
      <span className="chip-dot"></span><span className="chip-text">{value}</span>
    </span>
  )
}

/* Chip de vendedor responsable — visible solo en vista de administrador */
export function OwnerChip({ value, small }: { value: string; small?: boolean }) {
  const smallStyle = small ? { fontSize: 11, padding: '3px 8px' } : undefined
  const { bg, color } = hashChip(value)
  return (
    <span className="chip" style={{ ...smallStyle, background: bg, color, fontWeight: 700 }}>
      <UserRound size={11} strokeWidth={2.4} className="i-inline" style={{ marginRight: 3 }} aria-hidden="true" />{value}
    </span>
  )
}

/** Color del segmento (el mismo de su etiqueta TipoChip): para los puntos de color de los desplegables. */
export function segmentColor(value: string): string {
  const n = norm(value)
  if (!n) return 'var(--muted-2)'
  if (['hogar', 'residencial', 'casa', 'particular', 'persona'].some(k => n.includes(k))) return 'var(--brand)'
  if (['constructor', 'contratista', 'construccion', 'obra'].some(k => n.includes(k))) return 'var(--warning-fill)'
  if (['arquitecto', 'arquitecta', 'disenador', 'diseñador', 'arq'].some(k => n.includes(k))) return 'var(--c-cyan)'
  if (['empresa', 'comercial', 'negocio', 'corporativo', 'corporacion'].some(k => n.includes(k))) return 'var(--c-purple)'
  return hashChip(value).color
}

/* Chip de tipo de contacto */
export function TipoChip({ value, small }: { value: string; small?: boolean }) {
  const TIPO_MAP: Array<[string[], string]> = [
    [['constructor', 'contratista', 'construccion', 'obra'], 'chip-constructor'],
    [['arquitecto', 'arquitecta', 'disenador', 'diseñador', 'dis.', 'arq.', 'arq'], 'chip-arquitecto'],
    [['hogar', 'residencial', 'casa', 'particular', 'persona'], 'chip-hogar'],
    [['empresa', 'comercial', 'negocio', 'corporativo', 'corporacion'], 'chip-empresa'],
  ]
  const n = norm(value)
  const found = TIPO_MAP.find(([keys]) => keys.some(k => n.includes(k)))
  const smallStyle = small ? { fontSize: 11, padding: '3px 8px' } : undefined
  if (found) {
    return (
      <span className={`chip ${found[1]}`} style={smallStyle} title={value}>
        <span className="chip-dot"></span><span className="chip-text">{value}</span>
      </span>
    )
  }
  const { bg, color } = hashChip(value)
  return (
    <span className="chip" style={{ ...smallStyle, background: bg, color }} title={value}>
      <span className="chip-dot"></span><span className="chip-text">{value}</span>
    </span>
  )
}

/* Color determinístico para segmentos dinámicos en gráficas */
// Hex (no variables CSS): se usan como atributos de SVG en la dona
const SEG_COLORS = ['#E50A26', '#00BBD9', '#2FA855', '#F2B300', '#E51585', '#273DC5', '#34C0A6', '#8F8F8E']
/** Color de un canal de adquisición para gráficas (por palabra clave, si no por hash) */
const CANAL_COLOR_KEYS: Array<[string[], string]> = [
  [['whatsapp', 'whats app', 'wsp'], '#25D366'],
  [['facebook', 'instagram', 'tiktok', 'redes'], '#E51585'],
  [['referido', 'recomend'], '#2FA855'],
  [['tienda', 'visita', 'mostrador'], '#E50A26'],
  [['campaña', 'campana', 'publicidad', 'anuncio', 'ads'], '#273DC5'],
  [['google', 'web', 'internet'], '#00BBD9'],
  [['otro'], '#8F8F8E'],
]
export function canalColor(name: string) {
  const n = norm(name)
  const found = CANAL_COLOR_KEYS.find(([keys]) => keys.some(k => n.includes(k)))
  if (found) return found[1]
  let h = 5381
  for (let i = 0; i < n.length; i++) h = ((h << 5) + h) ^ n.charCodeAt(i)
  return SEG_COLORS[Math.abs(h) % SEG_COLORS.length]
}

export function segColor(index: number) {
  return SEG_COLORS[index % SEG_COLORS.length]
}

/* ── Formato de fechas ── */
const MESES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']
export function fmtDate(iso: string) {
  if (!iso) return ''
  const d = new Date(iso + 'T12:00:00')
  return `${d.getDate()} ${MESES[d.getMonth()]}`
}
export function fmtDateLong(iso: string) {
  if (!iso) return ''
  const d = new Date(iso + 'T12:00:00')
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`
}

/* Teléfonos: una sola implementación compartida con el servidor (lib/phone.ts) */
export { normalizePhone, fmtPhone } from '@/lib/phone'

/**
 * Dropdown de filtro reutilizable — reemplaza <select> nativo y filas de pills.
 * Usa un portal a document.body para que el panel flotante nunca quede recortado
 * por overflow:hidden/auto de un contenedor padre (p.ej. .filter-bar en mobile).
 */
export function FilterDropdown({
  value, options, onChange, countFor, triggerLabel, optionLabel, searchable = true, searchPlaceholder = 'Buscar…',
}: {
  value: string
  options: string[]
  onChange: (v: string) => void
  countFor?: (v: string) => number
  triggerLabel: (v: string) => string
  optionLabel?: (v: string) => string
  searchable?: boolean
  searchPlaceholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ]       = useState('')
  const [pos, setPos]   = useState<{ top: number; left: number; width: number } | null>(null)
  const btnRef   = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const PANEL_W = 240

  const computePos = () => {
    const r = btnRef.current?.getBoundingClientRect()
    if (!r) return
    let left = r.left
    if (left + PANEL_W > window.innerWidth - 8) left = Math.max(8, window.innerWidth - PANEL_W - 8)
    setPos({ top: r.bottom + 6, left, width: PANEL_W })
  }

  useEffect(() => {
    if (!open) return
    computePos()
    const onReflow = () => computePos()
    window.addEventListener('scroll', onReflow, true)
    window.addEventListener('resize', onReflow)
    return () => { window.removeEventListener('scroll', onReflow, true); window.removeEventListener('resize', onReflow) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    const h = (e: MouseEvent) => {
      const t = e.target as Node
      if (btnRef.current?.contains(t) || panelRef.current?.contains(t)) return
      setOpen(false); setQ('')
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); setQ('') } }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open])

  const all = ['Todos', ...options]
  const filtered = q ? all.filter(t => t.toLowerCase().includes(q.toLowerCase())) : all
  const label = (v: string) => optionLabel ? optionLabel(v) : v

  return (
    <>
      <button
        ref={btnRef}
        onClick={() => setOpen(o => !o)}
        // Oscuro solo cuando hay un filtro aplicado
        className={`filter-pill ${value !== 'Todos' ? 'active' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        style={{ display: 'flex', alignItems: 'center', gap: 8 }}
      >
        {triggerLabel(value)}
        {countFor && value !== 'Todos' && <span className="count">{countFor(value)}</span>}
        <ChevronDown size={12} strokeWidth={2.4} aria-hidden="true"
          style={{ marginLeft: 2, transition: 'transform 0.15s ease', transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>

      {open && pos && typeof document !== 'undefined' && createPortal(
        <div
          ref={panelRef}
          className="sel-panel"
          style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: Math.min(360, window.innerHeight - pos.top - 16) }}
        >
          {searchable && (
            <label className="sel-search">
              <Search strokeWidth={2.2} aria-hidden="true" />
              <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
            </label>
          )}
          <div className="sel-list" role="listbox">
            {filtered.length === 0 && <div className="sel-empty">Sin coincidencias</div>}
            {filtered.map(t => {
              const active = t === value
              return (
                <button
                  key={t}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`sel-option sel-option-btn${active ? ' is-selected' : ''}`}
                  onClick={() => { onChange(t); setOpen(false); setQ('') }}
                >
                  <span className="sel-text"><span className="sel-label">{label(t)}</span></span>
                  {countFor && <span className="sel-count">{countFor(t)}</span>}
                  {active && (
                    <Check className="sel-check" strokeWidth={2.8} aria-hidden="true" />
                  )}
                </button>
              )
            })}
          </div>
        </div>,
        document.body
      )}
    </>
  )
}

/* Icono de tendencia */
export function TrendIcon({ up }: { up: boolean }) {
  return up
    ? <TrendingUp size={13} style={{ color: 'var(--success)' }} aria-hidden="true" />
    : <TrendingDown size={13} style={{ color: 'var(--danger)' }} aria-hidden="true" />
}

/* SVG Donut */
export function Donut({ data, size = 140 }: { data: { label: string; value: number; color: string }[]; size?: number }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1
  const r = 56, c = 2 * Math.PI * r
  let acc = 0
  return (
    <svg viewBox="0 0 140 140" className="donut" style={{ width: size, height: size }}>
      <circle cx="70" cy="70" r={r} fill="none" style={{ stroke: 'var(--paper-2)' }} strokeWidth="18" />
      {data.map((d, i) => {
        const frac = d.value / total
        const len = c * frac
        const offset = c * acc
        acc += frac
        return (
          <circle key={i} cx="70" cy="70" r={r} fill="none"
            stroke={d.color} strokeWidth="18"
            strokeDasharray={`${len} ${c - len}`}
            strokeDashoffset={-offset}
            transform="rotate(-90 70 70)"
            strokeLinecap="butt"
          />
        )
      })}
      <text x="70" y="68" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="700" fontSize="26" style={{ fill: 'var(--ink)' }}>{total}</text>
      <text x="70" y="86" textAnchor="middle" fontSize="10" style={{ fill: 'var(--muted)' }} letterSpacing="0.08em">TOTAL</text>
    </svg>
  )
}
