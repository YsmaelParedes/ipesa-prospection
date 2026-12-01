'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import type { AudienceContact } from '@/lib/campaignAudience'
import type { Catalogs } from '@/lib/catalogs'
import { FILTERS, filterOptions, plain, type FilterKey, type FilterOption, type Filters } from '@/lib/campaignWizard'
import s from './campanas.module.css'

const fmt = (n: number) => n.toLocaleString('es-MX')
/** Con más opciones que estas, la lista trae buscador. */
const SEARCH_FROM = 9

/**
 * Los botones de filtro del paso «A quién» (Zona, Segmento, Etapa, Vendedor y
 * Canal). Cada uno abre su lista con casillas y cuántas personas hay en cada
 * opción; en el celular, como hoja desde abajo. Solo aparecen los filtros con
 * al menos dos opciones (o con algo elegido).
 */
export function FilterBar({ contacts, filters, catalogs, total, onChange }: {
  contacts: AudienceContact[]
  filters: Filters
  catalogs: Catalogs
  /** Cuántas personas quedan con los filtros (para el botón de la hoja). */
  total: number
  onChange: (next: Filters) => void
}) {
  const [open, setOpen] = useState<FilterKey | null>(null)
  const dims = useMemo(() => FILTERS.map(f => {
    const order = f.key === 'zone' ? catalogs.zones : f.key === 'segment' ? catalogs.segments : f.key === 'channel' ? catalogs.canales : []
    return { ...f, options: filterOptions(contacts, f.key, filters, order) }
  }).filter(d => d.options.length >= 2 || !!filters[d.key]?.length), [contacts, filters, catalogs])
  if (!dims.length) return null
  return (
    <div className={s.fbar} role="group" aria-label="Filtros">
      {dims.map(d => (
        <FilterMenu key={d.key} label={d.label} options={d.options} selected={filters[d.key] ?? []} total={total}
          open={open === d.key} onOpen={() => setOpen(d.key)} onClose={() => setOpen(null)}
          onChange={values => onChange({ ...filters, [d.key]: values })} />
      ))}
    </div>
  )
}

function FilterMenu({ label, options, selected, total, open, onOpen, onClose, onChange }: {
  label: string; options: FilterOption[]; selected: string[]; total: number
  open: boolean; onOpen: () => void; onClose: () => void; onChange: (values: string[]) => void
}) {
  const id = useId()
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState('')
  const [alignRight, setAlignRight] = useState(false)

  const toggle = () => {
    if (open) { onClose(); return }
    // Si no cabe a la derecha del botón, se abre hacia la izquierda
    const r = btn.current?.getBoundingClientRect()
    setAlignRight(!!r && r.left + 300 > window.innerWidth - 16)
    setQ('')
    onOpen()
  }

  // Al abrir: el buscador o la primera casilla (en el celular, la hoja sin abrir el teclado)
  useEffect(() => {
    if (!open) return
    const desktop = matchMedia('(min-width: 821px)').matches
    const first = desktop ? panel.current?.querySelector<HTMLInputElement>('input') : null
    ;(first ?? panel.current)?.focus({ preventScroll: true })
  }, [open])

  // Se cierra con Esc o al tocar fuera
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) onClose() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); btn.current?.focus() } }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key) }
  }, [open, onClose])

  const done = () => { onClose(); btn.current?.focus() }
  const term = plain(q.trim())
  const shown = term ? options.filter(o => plain(o.value).includes(term)) : options
  const on = new Set(selected)

  return (
    <div className={s.fw} ref={wrap}>
      <button ref={btn} type="button" className={`${s.fb} ${selected.length ? s.fbOn : ''}`}
        aria-expanded={open} aria-haspopup="dialog" aria-controls={open ? id : undefined} onClick={toggle}>
        {label}
        {selected.length > 0 && <b>· {selected.length === 1 ? selected[0] : fmt(selected.length)}</b>}
        <ChevronDown aria-hidden="true" />
      </button>
      {open && (
        <>
          <div className={s.fscrim} aria-hidden="true" onClick={done} />
          <div ref={panel} id={id} className={`${s.fpop} ${alignRight ? s.fpopR : ''}`} role="dialog" aria-label={label} tabIndex={-1}>
            <div className={s.fhd}><h3>{label}</h3></div>
            {options.length >= SEARCH_FROM && (
              <label className={s.fsr}>
                <Search aria-hidden="true" />
                <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar" aria-label={`Buscar en ${label.toLowerCase()}`} autoComplete="off" />
              </label>
            )}
            <div className={s.fls}>
              {shown.length ? shown.map(o => (
                <label key={o.value} className={s.fo}>
                  <input type="checkbox" checked={on.has(o.value)}
                    onChange={e => onChange(e.target.checked ? [...selected, o.value] : selected.filter(v => v !== o.value))} />
                  <span className={s.fl}>{o.value}</span>
                  <span className={s.fn}>{fmt(o.count)}</span>
                </label>
              )) : <p className={s.fempty}>Nada coincide con «{q.trim()}».</p>}
            </div>
            <div className={s.fft}>
              <button type="button" className={s.fclr} disabled={!selected.length} onClick={() => onChange([])}>Limpiar</button>
              <button type="button" className={`${s.fdone} ${s.press}`} onClick={done}>Ver {fmt(total)} {total === 1 ? 'persona' : 'personas'}</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
