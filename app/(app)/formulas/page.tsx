'use client'

import { useQueryEffect, useQueryRefresh } from '@/lib/useCachedQuery'
import { apiFetch } from '@/lib/apiClient'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Select } from '@/components/Select'
import { Sk, SkText } from '@/components/Skeleton'
import { FormulaCardsSkeleton } from '@/components/skeletons/FormulasSkeleton'
import { Check, ChevronLeft, Copy, FlaskConical, Info, Search, TriangleAlert, X } from 'lucide-react'
import { useSession } from '@/lib/profile'
import { screenAccess, viewerOf } from '@/lib/screenAccess'

/* ══════════════════════════════════════════════════════════
   TIPOS
══════════════════════════════════════════════════════════ */
type Colourant = {
  code: string
  shotsPerLiter: number | null
  mlPerLiter: number | null
  needsReview: boolean
}

type FormulaColor = {
  code: string
  name: string
  base: string
  colourants: Colourant[]
  swatch?: string
  /** Coincide con la búsqueda (los tonos que no, se ven tenues dentro de su tarjeta). */
  match: boolean
}

/** Una tarjeta del abanico: N185 → N185-1…N185-8. */
type Family = { code: string; colors: FormulaColor[] }

type CatalogSummary = { id: string; productLine: string; fandeck: string; colorCount: number }

type CatalogResponse = {
  id: string
  productLine: string
  fandeck: string
  colorCount: number
  familyCount: number
  families: Family[]
}

type VolumeId = 'l1' | 'l4' | 'l19' | 'custom'
type CustomUnit = 'L' | 'ml'

const PRESETS: { id: VolumeId; label: string; sub: string; liters: number | null }[] = [
  { id: 'l1',     label: 'Litro',  sub: '1 L',    liters: 1 },
  { id: 'l4',     label: 'Galón',  sub: '4 L',    liters: 4 },
  { id: 'l19',    label: 'Cubeta', sub: '19 L',   liters: 19 },
  { id: 'custom', label: 'Otra',   sub: 'L o mL', liters: null },
]

/** Tarjetas por página («Ver más tarjetas» pide otras tantas). */
const PAGE = 12

function fmtMl(v: number | null): string {
  if (v == null) return '—'
  if (v < 10) return v.toFixed(2)
  if (v < 100) return v.toFixed(1)
  return Math.round(v).toString()
}

/** Letra oscura o blanca sobre la muestra: la que dé más contraste. */
function inkOn(hex?: string): 'dark' | 'light' {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return 'dark'
  const ch = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const lum = 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5)
  // #131313 tiene luminancia ≈ 0.0065; el blanco, 1.
  return (lum + 0.05) / 0.0565 >= 1.05 / (lum + 0.05) ? 'dark' : 'light'
}

/** "N185-5" → "5": en celular la tarjeta solo cabe el número del tono. */
function shadeOf(code: string): string {
  const i = code.lastIndexOf('-')
  return i > 0 ? code.slice(i + 1) : code
}

const needsReview = (c: FormulaColor) => c.colourants.some(cn => cn.needsReview || cn.mlPerLiter == null)

/* ══════════════════════════════════════════════════════════
   PÁGINA
══════════════════════════════════════════════════════════ */
/**
 * Fórmulas es un extra que solo algunas tiendas tienen encendido. Sin él no
 * aparece en el menú; si alguien llega por la dirección, se le dice en lugar
 * de mostrar una lista vacía.
 */
export default function FormulasPage() {
  const session = useSession()
  if (session && screenAccess('formulas', viewerOf(session)).verdict !== 'open') {
    return (
      <div className="wa-card wa-empty small">
        <FlaskConical size={22} aria-hidden="true" />
        Las fórmulas no están activas en tu tienda.
      </div>
    )
  }
  return <Formulas />
}

function Formulas() {
  const [catalogs, setCatalogs]       = useState<CatalogSummary[]>([])
  const [catalogId, setCatalogId]     = useState<string>('')
  const [query, setQuery]             = useState('')
  const [limit, setLimit]             = useState(PAGE)
  const [families, setFamilies]       = useState<Family[]>([])
  const [familyCount, setFamilyCount] = useState(0)
  const [loading, setLoading]         = useState(false)
  // Ya llegaron las primeras tarjetas (o no hay catálogos): antes, todo va en gris
  const [ready, setReady]             = useState(false)
  const [selected, setSelected]       = useState<FormulaColor | null>(null)

  const [volume, setVolume]           = useState<VolumeId>('l1')
  const [customValue, setCustomValue] = useState('2.5')
  const [customUnit, setCustomUnit]   = useState<CustomUnit>('L')
  const [copied, setCopied]           = useState(false)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reqRef = useRef(0)

  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current) }, [])

  /* Catálogos disponibles */
  useQueryEffect(() => {
    apiFetch('/api/formulas')
      .then(r => r.json())
      .then(d => {
        setCatalogs(d.catalogs || [])
        if (d.catalogs?.[0]) setCatalogId(current => current || d.catalogs[0].id)
        else setReady(true)
      })
      .catch(() => setReady(true))
  }, [])

  const searchUrl = (id: string, q: string, n: number) => `/api/formulas/${id}?q=${encodeURIComponent(q)}&limit=${n}`

  const runSearch = useCallback((id: string, q: string, n: number) => {
    if (!id) return
    const req = ++reqRef.current
    setLoading(true)
    apiFetch(searchUrl(id, q, n))
      .then(r => r.json())
      .then((d: CatalogResponse) => {
        if (req !== reqRef.current) return
        setFamilies(d.families || [])
        setFamilyCount(d.familyCount ?? 0)
      })
      .catch(() => { /* Keep the last valid cards; the shared query status reports the failure. */ })
      .finally(() => { if (req === reqRef.current) { setLoading(false); setReady(true) } })
  }, [])

  /* Búsqueda con debounce */
  useQueryRefresh(catalogId ? [searchUrl(catalogId, query, limit)] : [], () => runSearch(catalogId, query, limit))
  useEffect(() => {
    if (!catalogId) return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => runSearch(catalogId, query, limit), 250)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [catalogId, query, limit, runSearch])

  const changeQuery = (q: string) => { setQuery(q); setLimit(PAGE) }
  const changeCatalog = (id: string) => {
    if (id === catalogId) return
    setSelected(null)
    setLimit(PAGE)
    setCatalogId(id)
  }
  const pick = (c: FormulaColor) => { setSelected(c); setCopied(false) }

  const liters = useMemo(() => {
    const preset = PRESETS.find(p => p.id === volume)
    if (preset?.liters != null) return preset.liters
    const n = Number(customValue.replace(',', '.'))
    if (!Number.isFinite(n) || n <= 0) return 0
    return customUnit === 'ml' ? n / 1000 : n
  }, [volume, customValue, customUnit])

  const volumeLabel = volume === 'custom'
    ? `${customValue.trim()} ${customUnit === 'ml' ? 'mL' : 'L'}`
    : PRESETS.find(p => p.id === volume)?.sub ?? ''

  const activeCatalog = catalogs.find(c => c.id === catalogId)
  const pending = !ready || (loading && families.length === 0)
  const loadingMore = loading && families.length > 0 && limit > families.length
  const catalogName = activeCatalog ? `${activeCatalog.productLine} · ${activeCatalog.fandeck}` : ''

  const copyFormula = async () => {
    if (!selected || liters === 0) return
    const lines = [
      `${selected.code} ${selected.name}`,
      `${catalogName} · Base ${selected.base}`,
      `Para ${volumeLabel}:`,
      ...selected.colourants.map(cn =>
        `${cn.code}: ${cn.needsReview || cn.mlPerLiter == null ? 'verificar fórmula original' : `${fmtMl(cn.mlPerLiter * liters)} mL`}`),
    ]
    try { await navigator.clipboard.writeText(lines.join('\n')) } catch { return }
    setCopied(true)
    if (copyTimer.current) clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopied(false), 1800)
  }

  const totalMlPerLiter = selected
    ? selected.colourants.reduce((sum, cn) => sum + (cn.needsReview || cn.mlPerLiter == null ? 0 : cn.mlPerLiter), 0)
    : 0

  return (
    <>
      <div className="section-head">
        <h2>Fórmulas</h2>
      </div>

      <div className={`formulas-toolbar${selected ? ' is-hidden' : ''}`}>
        <div className="formulas-catalog">
          {catalogs.length > 0 ? (
            <Select
              value={catalogId}
              onChange={changeCatalog}
              aria-label="Catálogo de fórmulas"
              style={{ width: '100%', minHeight: 44, fontWeight: 700 }}
              options={catalogs.map(c => ({
                value: c.id,
                label: `${c.productLine} · ${c.fandeck}`,
                hint: `${c.colorCount.toLocaleString('es-MX')} colores`,
              }))}
            />
          ) : !ready ? <Sk h={44} r={6} /> : null}
        </div>
        <div className="formulas-search">
          <Search size={18} strokeWidth={2} aria-hidden="true" style={{ color: 'var(--muted)', flexShrink: 0 }} />
          <input
            aria-label="Buscar color por código, tarjeta o nombre"
            placeholder="Código, tarjeta o nombre, ej. N185"
            value={query}
            onChange={e => changeQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') changeQuery('') }}
          />
          {query && (
            <button type="button" className="formulas-clear" onClick={() => changeQuery('')} aria-label="Limpiar búsqueda">
              <X size={16} strokeWidth={2.25} aria-hidden="true" />
            </button>
          )}
        </div>
        <span className="formulas-meta">
          {pending ? <SkText w={120} inline /> : query
            ? `${familyCount} tarjeta${familyCount !== 1 ? 's' : ''}`
            : activeCatalog ? `${activeCatalog.colorCount.toLocaleString('es-MX')} colores` : ''}
        </span>
      </div>

      <div className="formulas-grid">
        {/* ── Tarjetas del abanico ── */}
        <section className={`formulas-cards${selected ? ' is-hidden' : ''}`} aria-label="Tarjetas del abanico">
          {pending ? <FormulaCardsSkeleton /> : (
            <>
              {families.map(f => (
                <div key={f.code} className="formulas-family">
                  <div className="formulas-family-head">
                    <h3>{f.code}</h3>
                    <span>{f.colors.length} tono{f.colors.length !== 1 ? 's' : ''}</span>
                  </div>
                  <div className="formulas-strip" style={{ gridTemplateColumns: `repeat(${f.colors.length}, minmax(0, 1fr))` }}>
                    {f.colors.map(c => {
                      const isSel = selected?.code === c.code
                      return (
                        <button
                          key={c.code}
                          type="button"
                          className={`formulas-chip ink-${inkOn(c.swatch)}${isSel ? ' is-sel' : ''}${c.match ? '' : ' is-dim'}`}
                          style={{ background: c.swatch || 'var(--paper)' }}
                          aria-pressed={isSel}
                          aria-label={`${c.code} ${c.name}, base ${c.base}`}
                          title={c.name}
                          onClick={() => pick(c)}
                        >
                          {needsReview(c) && <TriangleAlert className="formulas-chip-warn" strokeWidth={2.5} aria-hidden="true" />}
                          <span className="formulas-chip-code">{c.code}</span>
                          <span className="formulas-chip-short">{shadeOf(c.code)}</span>
                          <span className="formulas-chip-name">{c.name}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
              {loadingMore && <FormulaCardsSkeleton cards={2} />}
              {!loading && families.length === 0 && (
                <p className="formulas-empty">Ningún color coincide con «{query}».</p>
              )}
              {!loadingMore && familyCount > families.length && (
                <button type="button" className="btn btn-ghost formulas-more" onClick={() => setLimit(n => n + PAGE)}>
                  Ver más tarjetas
                </button>
              )}
            </>
          )}
        </section>

        {/* ── Ficha del color ── */}
        <div className={`formulas-side${selected ? '' : ' is-empty'}`}>
          {selected && (
            <button type="button" className="formulas-back btn btn-ghost" onClick={() => setSelected(null)}>
              <ChevronLeft size={15} aria-hidden="true" />
              Volver a las tarjetas
            </button>
          )}
          <aside className="panel formulas-detail" aria-label="Fórmula del color">
            {!selected ? (
              <div className="formulas-detail-empty">Elige un tono de una tarjeta para ver su fórmula en mL.</div>
            ) : (
              <>
                <div className="formulas-detail-swatch" style={{ background: selected.swatch || 'var(--paper)' }} />
                <div className="formulas-detail-body">
                  <div className="formulas-detail-head">
                    <div style={{ minWidth: 0 }}>
                      <h2 className="formulas-detail-code">{selected.code}</h2>
                      <p className="formulas-detail-name">{selected.name}</p>
                      <p className="formulas-detail-cat">{catalogName}</p>
                    </div>
                    <div className="formulas-base">
                      <span>Base</span>
                      <strong>{selected.base}</strong>
                    </div>
                  </div>

                  <div className="formulas-section">
                    <span id="formulas-vol-label" className="formulas-label">Cantidad a preparar</span>
                    <div role="group" aria-labelledby="formulas-vol-label" className="formulas-vol">
                      {PRESETS.map(p => (
                        <button
                          key={p.id}
                          type="button"
                          aria-pressed={volume === p.id}
                          onClick={() => { setVolume(p.id); setCopied(false) }}
                        >
                          <span>{p.label}</span>
                          <span>{p.sub}</span>
                        </button>
                      ))}
                    </div>
                    {volume === 'custom' && (
                      <div className="formulas-custom">
                        <input
                          aria-label="Cantidad"
                          inputMode="decimal"
                          value={customValue}
                          onChange={e => { setCustomValue(e.target.value); setCopied(false) }}
                        />
                        <Select
                          value={customUnit}
                          onChange={v => { setCustomUnit(v as CustomUnit); setCopied(false) }}
                          aria-label="Unidad"
                          style={{ minHeight: 44 }}
                          options={[{ value: 'L', label: 'Litros' }, { value: 'ml', label: 'mL' }]}
                        />
                      </div>
                    )}
                  </div>

                  <div className="formulas-section">
                    <h3 className="formulas-label">{liters > 0 ? `Fórmula para ${volumeLabel}` : 'Fórmula'}</h3>
                    <ul className="formulas-colourants">
                      {selected.colourants.map((cn, i) => {
                        const review = cn.needsReview || cn.mlPerLiter == null
                        const share = !review && totalMlPerLiter > 0 ? Math.max(4, Math.round((cn.mlPerLiter! / totalMlPerLiter) * 100)) : 0
                        return (
                          <li key={i}>
                            <span className="formulas-cn-code">{cn.code}</span>
                            {review ? (
                              <span className="formulas-cn-review" title="Este valor no cuadra en el documento fuente — verifica la fórmula original antes de usarla">
                                <TriangleAlert className="i-inline" aria-hidden="true" /> Verificar fórmula original
                              </span>
                            ) : (
                              <>
                                <span className="formulas-cn-bar" aria-hidden="true"><span style={{ width: `${share}%` }} /></span>
                                <span className="formulas-cn-ml">
                                  {liters > 0 ? fmtMl(cn.mlPerLiter! * liters) : '—'} <small>mL</small>
                                </span>
                              </>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                    {liters === 0 && <p className="formulas-hint">Escribe una cantidad mayor a 0 para calcular.</p>}
                  </div>

                  <button
                    type="button"
                    className={`btn btn-ghost formulas-copy${copied ? ' is-copied' : ''}`}
                    onClick={copyFormula}
                    disabled={liters === 0}
                  >
                    <span className="formulas-copy-icons" aria-hidden="true">
                      <Copy className="ic ic-copy" size={16} strokeWidth={2.75} />
                      <Check className="ic ic-done" size={16} strokeWidth={2.75} />
                    </span>
                    <span aria-live="polite">{copied ? 'Fórmula copiada' : 'Copiar fórmula'}</span>
                  </button>

                  <p className="formulas-note">
                    <Info size={14} strokeWidth={2.5} aria-hidden="true" style={{ flexShrink: 0 }} />
                    Convertido de shots (1/48 oz) a mL.
                  </p>
                </div>
              </>
            )}
          </aside>
        </div>
      </div>
    </>
  )
}
