'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, ChevronLeft } from 'lucide-react'
import { apiFetch } from '@/lib/apiClient'
import { MESES, isSameDay, pad } from '@/lib/datetime'
import {
  KIND_LABELS, MAX_NOTE, MAX_REPLY, OBSERVATION_STATUSES, OBSERVATION_STATUS_LABELS, photoUrl, screenLabel,
  type Observation, type ObservationList, type ObservationStatus,
} from '@/lib/observations'
import { planOf } from '@/lib/stores'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { usePagedList } from '@/lib/usePagedList'
import { LoadFailed } from '@/components/LoadFailed'
import { PageCount } from '@/components/PageCount'
import { Badge, ListFoot, PickFilter, ViewTabs, type Tone } from '@/components/list/parts'
import { ObservationListSkeleton, ObservationSkeleton } from './Skeletons'
import { VIEWS } from './views'
import l from '@/components/list/list.module.css'
import s from './observaciones.module.css'

const TONES: Record<ObservationStatus, Tone> = { nueva: 'danger', proceso: 'warn', lista: 'ok', descartada: 'muted' }
const KIND_FILTER = [{ value: '', label: 'Errores e ideas' }, { value: 'falla', label: 'Solo errores' }, { value: 'idea', label: 'Solo ideas' }]
const PATH = '/observaciones'
const NO_STORES: ObservationList['stores'] = []

/** «Hoy, 10:42», «Ayer», «29 dic»; con `full`, siempre con su hora. */
function when(iso: string, full = false): string {
  const d = new Date(iso), now = new Date(), yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const time = `, ${d.getHours()}:${pad(d.getMinutes())}`
  if (isSameDay(d, now)) return `Hoy${time}`
  if (isSameDay(d, yesterday)) return `Ayer${full ? time : ''}`
  return `${d.getDate()} ${MESES[d.getMonth()]}${d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`}${full ? time : ''}`
}

/**
 * Observaciones de todas las tiendas: la lista a la izquierda y, a la derecha,
 * la que se está revisando (en el celular, una pantalla a la vez). La elegida
 * va en la dirección (?id=), así la abre el aviso del celular.
 */
export function ObservationsView() {
  const router = useRouter()
  const id = useSearchParams().get('id')
  const [view, setView] = useState<(typeof VIEWS)[number]['key']>('todas')
  const [store, setStore] = useState('')
  const [kind, setKind] = useState('')

  const filters = new URLSearchParams({ ...(view !== 'todas' ? { status: view } : {}), ...(store ? { store } : {}), ...(kind ? { kind } : {}) })
  const list = usePagedList<Observation, ObservationList>(`/api/observations${filters.size ? `?${filters}` : ''}`, d => d.observations)
  // Los totales y las tiendas se quedan a la vista mientras llega otro filtro
  const [known, setKnown] = useState<ObservationList>()
  if (list.data && list.data !== known) setKnown(list.data)
  const total = known && Object.values(known.counts).reduce((a, n) => a + n, 0)
  const views = VIEWS.map(v => ({ ...v, count: known && (v.key === 'todas' ? total : known.counts[v.key]) }))
  const stores = known?.stores ?? NO_STORES

  // En computadora, sin elegir ninguna se ve la primera de cada vista; en el celular, la lista.
  // Se queda esa aunque salga de la vista (se marcó como Lista) o llegue una más nueva
  const first = list.rows[0]?.id, shown = filters.toString()
  const [auto, setAuto] = useState<{ shown: string; id: string }>()
  if (!id && first && auto?.shown !== shown) setAuto({ shown, id: first })
  const selected = id ?? auto?.id
  const open = (next: string) => router.push(`${PATH}?id=${next}`, { scroll: false })

  return (
    <>
      <div className={`${l.head} ${id ? s.away : ''}`}>
        <h2>Observaciones</h2>
        {total !== undefined && <span className={l.headCount}>{total.toLocaleString('es-MX')}</span>}
      </div>
      {total !== undefined && <PageCount>{total.toLocaleString('es-MX')} {total === 1 ? 'observación' : 'observaciones'}</PageCount>}

      <section className={l.card}>
        <div className={`${s.top} ${id ? s.away : ''}`}>
          <ViewTabs views={views} value={view} onChange={setView} />
          <div className={s.filters}>
            <PickFilter label="Tienda" value={store} onChange={setStore} options={[{ value: '', label: 'Todas las tiendas' }, ...stores.map(t => ({ value: t.id, label: t.name }))]} />
            <PickFilter label="Tipo" value={kind} onChange={setKind} options={KIND_FILTER} />
          </div>
        </div>
        <div className={s.split}>
          <div className={`${s.list} ${id ? s.away : ''}`}>
            {list.loading ? <ObservationListSkeleton />
              : !list.data ? <LoadFailed message={list.error?.message} onRetry={list.reload} />
              : !list.rows.length ? <p className={s.none}>{total || filters.size ? 'No hay observaciones con estos filtros.' : 'Todavía no llega ninguna. Aquí aparecen las que mandan las tiendas con el botón «Observaciones».'}</p>
              : list.rows.map(o => (
                <button key={o.id} type="button" className={s.row} aria-current={selected === o.id || undefined} data-auto={!id || undefined} onClick={() => open(o.id)}>
                  <span className={s.rowTop}>
                    <Badge tone={TONES[o.status]}>{OBSERVATION_STATUS_LABELS[o.status]}</Badge>
                    <span>{KIND_LABELS[o.kind]}</span>
                    <time dateTime={o.createdAt}>{when(o.createdAt)}</time>
                  </span>
                  <span className={s.rowText}>{o.body}</span>
                  <span className={s.rowWho}>{o.author?.name ?? 'Cuenta eliminada'} · {o.store.name}</span>
                </button>
              ))}
            {(list.more || list.full) && (
              <ListFoot shown={list.rows.length} total={list.data?.total ?? 0} more={list.more} full={list.full} busy={list.loadingMore} failed={list.moreFailed} onMore={list.loadMore} />
            )}
          </div>
          <div className={`${s.detail} ${id ? '' : s.auto}`}>
            {selected ? <Detail key={selected} id={selected} listed={list.rows.find(o => o.id === selected)} onBack={() => router.replace(PATH, { scroll: false })} />
              : list.loading && <ObservationSkeleton />}
          </div>
        </div>
      </section>
    </>
  )
}

type One = { observation: Observation }

function Detail({ id, listed, onBack }: { id: string; listed?: Observation; onBack: () => void }) {
  const { data, error, edit, reload } = useCachedQuery<One>(`/api/observations/${id}`, { keep: true })
  const [failed, setFailed] = useState('')
  const o = data?.observation ?? listed
  const back = <button type="button" className={s.back} onClick={onBack}><ChevronLeft size={18} aria-hidden="true" />Observaciones</button>

  /** Guarda un cambio; se ve al momento y, si falla, regresa a como estaba. */
  async function save(change: Partial<Pick<Observation, 'status' | 'note'>>): Promise<boolean> {
    setFailed('')
    edit(d => ({ observation: { ...d.observation, ...change } }))
    try {
      const r = await apiFetch(`/api/observations/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) })
      if (r.ok) return true
      setFailed((await r.json().catch(() => null))?.error || 'No se pudo guardar el cambio.')
    } catch {
      setFailed('Sin conexión: el cambio no se guardó.')
    }
    void reload()
    return false
  }

  if (!o) return <>{back}{error ? <LoadFailed message={error.message} onRetry={reload} /> : <ObservationSkeleton />}</>

  const facts: [string, React.ReactNode][] = [
    ['Quién', o.author ? <>{o.author.name}<small>{o.role === 'admin' ? 'Administrador' : 'Vendedor'} · <a href={`mailto:${o.author.email}`}>{o.author.email}</a></small></> : 'Ya no tiene cuenta'],
    ['Tienda', <>{o.store.name} ({planOf(o.store.plan).label})</>],
    ['Cuándo', when(o.createdAt, true)],
    ['Tipo', KIND_LABELS[o.kind]],
    ['Pantalla', screenLabel(o.screen)],
    ['Equipo', o.device || 'Sin dato'],
    ['Versión', o.version || 'Sin dato'],
  ]

  return (
    <article aria-label="Observación">
      {back}
      <div className={s.states} role="group" aria-label="Estado">
        {OBSERVATION_STATUSES.map(st => (
          <button key={st} type="button" aria-pressed={o.status === st} onClick={() => { if (o.status !== st) void save({ status: st }) }}>{OBSERVATION_STATUS_LABELS[st]}</button>
        ))}
      </div>
      {failed && <p className="field-error" role="alert">{failed}</p>}
      {o.status === 'lista' && o.author && <Notice observation={o} name={o.author.name.split(/\s+/)[0]} onSent={observation => edit(() => ({ observation }))} />}
      <p className={s.body}>{o.body}</p>
      <div className={s.cols}>
        <div>
          {Array.from({ length: o.photos }, (_, n) => (
            <a key={n} className={s.photo} href={photoUrl(id, n)} target="_blank" rel="noopener" title="Ver en grande">
              <img src={photoUrl(id, n)} alt={o.photos > 1 ? `Foto ${n + 1} de ${o.photos}` : 'La foto que mandó'} />
            </a>
          ))}
          {o.photosDeletedAt && <p className={s.gone}>Las fotos se borraron el {when(o.photosDeletedAt)}, 90 días después de cerrarla.</p>}
          <Note value={o.note} onSave={note => save({ note })} />
        </div>
        <dl className={s.facts}>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </div>
    </article>
  )
}

/** La nota se guarda sola: al dejar de escribir, al salir del campo y al irse a otra observación. */
function Note({ value, onSave }: { value: string; onSave: (note: string) => Promise<boolean> }) {
  // null: sin tocar, se ve lo que hay en el servidor
  const [text, setText] = useState<string | null>(null)
  const [state, setState] = useState<'' | 'Guardando…' | 'Guardada'>('')
  const pending = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const save = useRef(onSave)
  save.current = onSave

  const flush = useRef(async () => {
    clearTimeout(timer.current)
    const note = pending.current
    if (note === null) return
    pending.current = null
    setState('Guardando…')
    const ok = await save.current(note.trim())
    // Si falló, queda por guardar: se vuelve a intentar al escribir o salir del campo
    if (!ok && pending.current === null) pending.current = note
    setState(ok && pending.current === null ? 'Guardada' : '')
  }).current
  useEffect(() => () => { void flush() }, [flush])

  return (
    <div className={s.note}>
      <label htmlFor="observation-note">Nota para ti <span aria-live="polite">{state}</span></label>
      <textarea id="observation-note" value={text ?? value} maxLength={MAX_NOTE} placeholder="Solo tú la ves" onBlur={() => void flush()}
        onChange={e => {
          setText(e.target.value); setState('')
          pending.current = e.target.value
          clearTimeout(timer.current)
          timer.current = setTimeout(() => void flush(), 800)
        }} />
    </div>
  )
}

/** Ya está lista: avisarle por correo a quien la mandó, una sola vez. */
function Notice({ observation: o, name, onSent }: { observation: Observation; name: string; onSent: (o: Observation) => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (o.notifiedAt) return <p className={`${s.notice} ${s.noticeDone}`}><Check size={17} aria-hidden="true" />Ya le avisaste a {name}.</p>

  async function send(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const r = await apiFetch(`/api/observations/${o.id}/email`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text.trim() }) })
      const d = await r.json().catch(() => null)
      if (r.ok && d?.observation) onSent(d.observation)
      else setError(d?.error || 'No se pudo enviar el correo. Intenta de nuevo.')
    } catch {
      setError('Sin conexión: el correo no salió.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className={s.notice} onSubmit={send}>
      <label htmlFor="observation-reply">¿Le avisas a {name} por correo que ya quedó?</label>
      <div>
        <input id="observation-reply" value={text} maxLength={MAX_REPLY} placeholder="Agrega una línea, si quieres" disabled={busy} onChange={e => setText(e.target.value)} />
        <button type="submit" className="btn btn-dark" disabled={busy}>{busy ? 'Enviando…' : 'Enviar correo'}</button>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </form>
  )
}
