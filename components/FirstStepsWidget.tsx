'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight, Check, ChevronDown, ChevronUp } from 'lucide-react'
import { useSession } from '@/lib/profile'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { useDataChanged } from '@/lib/crmEvents'
import { nextStep, type FirstStep } from '@/lib/firstSteps'
import { HELP_BASE } from '@/lib/helpDocs'
import s from './FirstStepsWidget.module.css'

/**
 * Primeros pasos: vive abajo a la derecha hasta que la persona hace todos.
 * No se cierra, solo se minimiza. Lo hecho lo dice el servidor; lo que se
 * recuerda en el equipo (por tienda y persona) es si está minimizado, si ya lo
 * vio con pasos pendientes y si ya terminó.
 */

type Saved = { min?: boolean; started?: boolean; finished?: boolean }

const keyOf = (storeId: string, uid: string) => `crm:first-steps:${storeId}:${uid}`
function readSaved(key: string): Saved {
  try { return JSON.parse(window.localStorage.getItem(key) || '{}') as Saved } catch { return {} }
}

/** Pantallas donde taparía lo que se está haciendo: la bandeja de WhatsApp y el editor de una cotización. */
const hiddenAt = (pathname: string) => pathname.startsWith('/whatsapp') || /^\/cotizaciones\/.+/.test(pathname)

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)

export function FirstStepsWidget({ fab }: { fab: boolean }) {
  const session = useSession()
  const pathname = usePathname()
  const store = session?.store
  const enabled = !!session && !!store && store.access !== 'readonly' && !session.litroBlocked
  const key = enabled ? keyOf(store.id, session.user.id) : null

  const [saved, setSaved] = useState<Saved | null>(null)
  useEffect(() => { setSaved(key ? readSaved(key) : null) }, [key])
  const save = useCallback((patch: Saved) => {
    if (!key) return
    setSaved(prev => {
      const next = { ...prev, ...patch }
      try { window.localStorage.setItem(key, JSON.stringify(next)) } catch {}
      return next
    })
  }, [key])

  const query = useCachedQuery<{ steps: FirstStep[] }>(key && saved && !saved.finished ? '/api/data/first-steps' : null)
  const { reload } = query
  // Al volver de hacer un paso (otra pantalla) o al guardar algo, se revisa otra vez
  const lastPath = useRef(pathname)
  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    void reload()
  }, [pathname, reload])
  useDataChanged(['contact', 'commercial', 'reminder', 'activity'], () => { void reload() })

  const steps = query.data?.steps
  const allDone = !!steps && steps.every(st => st.done)

  useEffect(() => {
    if (!steps || !saved || saved.finished) return
    // Quien ya tenía todo hecho no lo ve nunca; quien lo vio a medias recibe la felicitación
    if (allDone && !saved.started) save({ finished: true })
    else if (!allDone && !saved.started) save({ started: true })
  }, [steps, allDone, saved, save])

  const visible = !!steps && !!saved && !saved.finished && !!saved.started && !hiddenAt(pathname)
  const open = visible && (allDone || !saved?.min)

  // El botón «Volver arriba» se mueve para no quedar encima
  useEffect(() => {
    const root = document.documentElement
    if (visible) root.dataset.firstSteps = open ? 'open' : 'min'
    else delete root.dataset.firstSteps
    return () => { delete root.dataset.firstSteps }
  }, [visible, open])

  // En el celular, Escape (o atrás en el teclado) baja la hoja
  useEffect(() => {
    if (!open || allDone) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') save({ min: true }) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, allDone, save])

  if (!visible || !steps) return null

  const total = steps.length
  const count = steps.filter(st => st.done).length
  const current = nextStep(steps)
  const countLabel = `${count} de ${total} listo${total !== 1 ? 's' : ''}`

  if (allDone) {
    return (
      <section className={`${s.panel} ${s.panelDone}`} aria-label="Primeros pasos terminados">
        <div className={s.done}>
          <span className={s.doneBadge}><Check size={24} strokeWidth={2.6} /></span>
          <h2 className={s.doneTitle}>Tu tienda ya está en marcha</h2>
          <p className={s.doneText}>Completaste los primeros pasos. Si tienes dudas, en Ayuda está la guía de cada sección.</p>
          <div className={s.doneActions}>
            <Link href={HELP_BASE} className="btn btn-ghost" onClick={() => save({ finished: true })}>Ver la ayuda</Link>
            <button type="button" className="btn btn-dark" onClick={() => save({ finished: true })}>Listo</button>
          </div>
        </div>
      </section>
    )
  }

  if (!open) {
    return (
      <button type="button" className={`${s.mini} ${fab ? s.withFab : ''}`} onClick={() => save({ min: false })} aria-expanded={false} aria-label={`Primeros pasos: ${countLabel}. Abrir`}>
        <span className={s.ring} style={{ background: `conic-gradient(var(--brand) ${Math.round((count / total) * 360)}deg, var(--paper-2) 0deg)` }}>
          <span>{count}</span>
        </span>
        <span className={s.miniText}>
          <strong>Primeros pasos</strong>
          <small className={s.desk}>{countLabel}</small>
          <small className={s.phone}>{current ? `Sigue: ${lowerFirst(current.title)}` : countLabel}</small>
        </span>
        <ChevronUp size={16} className={s.miniChevron} aria-hidden="true" />
      </button>
    )
  }

  return (
    <>
      <div className={s.scrim} onClick={() => save({ min: true })} aria-hidden="true" />
      <section className={s.panel} aria-labelledby="first-steps-title">
        <div className={s.head}>
          <div className={s.headRow}>
            <div className={s.headText}>
              <h2 id="first-steps-title">Primeros pasos</h2>
              <p>{countLabel}</p>
            </div>
            <button type="button" className={s.minBtn} onClick={() => save({ min: true })} aria-expanded={true} aria-label="Minimizar primeros pasos">
              <ChevronDown size={16} />
            </button>
          </div>
          <div className={s.bar} role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={count} aria-label="Avance">
            <i style={{ width: `${(count / total) * 100}%` }} />
          </div>
        </div>
        <ol className={s.list}>
          {steps.map((st, i) => (
            <li key={st.id}>
              {st.done ? (
                <div className={s.row}>
                  <span className={`${s.num} ${s.numDone}`}><Check size={13} strokeWidth={3} aria-hidden="true" /><span className="sr-only">Hecho:</span></span>
                  <span className={s.titleDone}>{st.title}</span>
                </div>
              ) : st.id === current?.id ? (
                <div className={s.current}>
                  <span className={`${s.num} ${s.numCurrent}`}>{i + 1}</span>
                  <div className={s.currentBody}>
                    <strong>{st.title}</strong>
                    <span>{st.text}</span>
                    <div className={s.currentActions}>
                      <Link href={st.href} className={s.go} onClick={() => save({ min: true })}>
                        {st.cta} <ArrowRight size={14} strokeWidth={2.2} aria-hidden="true" />
                      </Link>
                      <small>{st.time}</small>
                    </div>
                  </div>
                </div>
              ) : (
                <div className={s.row}>
                  <span className={s.num}>{i + 1}</span>
                  <span className={s.title}>{st.title}</span>
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}
