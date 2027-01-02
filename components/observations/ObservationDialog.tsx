'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Check, ImagePlus, Lightbulb, Pencil, Trash2, TriangleAlert, X } from 'lucide-react'
import { apiFetch } from '@/lib/apiClient'
import { CURRENT_VERSION } from '@/lib/changelog'
import { MAX_OBSERVATION, MAX_PHOTOS, MIN_OBSERVATION, deviceLabel, screenOf, textLength, type ObservationKind } from '@/lib/observations'
import { photoFromFile, photoOfScreen, photoToSend, type Mark, type Photo } from '@/lib/observationPhotos'
import { Sk } from '@/components/Skeleton'
import { MarkedPhoto, PhotoEditor } from './PhotoEditor'
import s from './observations.module.css'

const KINDS = [
  { value: 'falla', label: 'Algo falla', icon: TriangleAlert, ask: '¿Qué pasó?', hint: 'Qué estabas haciendo y qué salió mal' },
  { value: 'idea', label: 'Tengo una idea', icon: Lightbulb, ask: '¿Cuál es tu idea?', hint: 'Qué te gustaría poder hacer y para qué' },
] as const satisfies readonly { value: ObservationKind; label: string; icon: unknown; ask: string; hint: string }[]

const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
const forget = (photos: Photo[]) => photos.forEach(p => URL.revokeObjectURL(p.url))

/**
 * La ventana de Observaciones: contar algo que falla o una idea, con hasta
 * tres fotos. Se queda montada en la app, así que lo escrito no se pierde al
 * cerrarla para ir a otra pantalla (y tomarle la foto); «Cancelar» sí lo
 * descarta. Nada de lo que tiene `data-observation` sale en la captura.
 */
export function ObservationDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ids = useId()
  const [step, setStep] = useState<'form' | 'foto' | 'gracias'>('form')
  const [kind, setKind] = useState<ObservationKind>('falla')
  const [body, setBody] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  /** Las que se están preparando: no se puede enviar sin ellas. */
  const [adding, setAdding] = useState(0)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const card = useRef<HTMLDivElement>(null)
  const files = useRef<HTMLInputElement>(null)
  // El mismo id al reintentar: si la primera sí llegó, no se guarda dos veces.
  // Si cambió algo, va con otro: la que llegó no traía ese cambio
  const sendId = useRef('')
  useEffect(() => { sendId.current = '' }, [kind, body, photos])
  const shown = useRef<Photo[]>([])
  // Lo que se termine de preparar después de enviar o cancelar ya no es de esta observación
  const round = useRef(0)
  shown.current = photos
  const taken = useRef(0)
  taken.current = photos.length + adding
  useEffect(() => () => forget(shown.current), [])

  const copy = KINDS.find(k => k.value === kind)!
  const edited = photos.find(p => p.id === editing)
  const full = taken.current >= MAX_PHOTOS
  const ready = textLength(body.trim()) >= MIN_OBSERVATION && !adding

  const reset = () => {
    forget(shown.current)
    setPhotos([]); setBody(''); setKind('falla'); setError(''); setEditing(null); setStep('form')
    round.current++
  }
  // Cerrar conserva lo escrito; después de enviar ya no hay nada que conservar
  const close = useCallback(() => {
    onClose()
    setStep(v => (v === 'gracias' ? 'form' : v))
  }, [onClose])

  const addFiles = useCallback(async (list: File[]) => {
    setError('')
    const room = Math.max(0, MAX_PHOTOS - taken.current), mine = round.current
    const fit = list.slice(0, room)
    setAdding(n => n + fit.length)
    for (const file of fit) {
      const photo = await photoFromFile(file).catch(() => null)
      setAdding(n => n - 1)
      if (mine !== round.current) { if (photo) forget([photo]); continue }
      if (photo) setPhotos(ps => (ps.length < MAX_PHOTOS ? [...ps, photo] : ps))
      else setError('No pudimos abrir esa foto. Prueba con un JPG o un PNG.')
    }
    if (list.length > room && mine === round.current) setError(`Puedes mandar hasta ${MAX_PHOTOS} fotos.`)
  }, [])

  const capture = async () => {
    setError('')
    setStep('foto')
    // La ventana tiene que haberse quitado antes de tomar la foto
    await frame(); await frame()
    try {
      const photo = await photoOfScreen()
      setPhotos(ps => (ps.length < MAX_PHOTOS ? [...ps, photo] : ps))
    } catch (e) {
      console.warn('[observaciones] captura', e)
      setError('No se pudo tomar la foto. Haz una captura con tu equipo y agrégala aquí.')
    } finally {
      setStep('form')
    }
  }

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready || sending) return
    setSending(true); setError('')
    try {
      sendId.current ||= crypto.randomUUID()
      const form = new FormData()
      form.set('id', sendId.current)
      form.set('kind', kind)
      form.set('body', body.trim())
      form.set('screen', screenOf(window.location.pathname, window.location.search))
      form.set('device', deviceLabel({
        ua: navigator.userAgent, platform: navigator.platform, maxTouchPoints: navigator.maxTouchPoints,
        width: window.innerWidth, height: window.innerHeight,
      }))
      form.set('version', CURRENT_VERSION)
      for (const photo of photos) form.append('photo', await photoToSend(photo), 'foto.jpg')
      const r = await apiFetch('/api/observations', { method: 'POST', body: form })
      if (!r.ok) {
        setError((await r.json().catch(() => null))?.error || 'No pudimos enviar tu observación. Intenta de nuevo.')
        return
      }
      reset()
      setStep('gracias')
    } catch {
      setError('No pudimos enviar tu observación. Revisa tu conexión e intenta de nuevo.')
    } finally {
      setSending(false)
    }
  }

  // Pegar una captura en cualquier parte de la ventana. Si lo copiado también es texto (de Excel, de Word), se pega el texto
  const editable = open && step === 'form' && !editing && !sending
  useEffect(() => {
    if (!editable) return
    const onPaste = (e: ClipboardEvent) => {
      const images = [...(e.clipboardData?.files ?? [])].filter(f => f.type.startsWith('image/'))
      if (!images.length || e.clipboardData?.types.includes('text/plain')) return
      e.preventDefault()
      void addFiles(images)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [editable, addFiles])

  // Foco: entra a la ventana al abrirse y regresa a donde estaba al cerrarse
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    return () => { before?.focus?.() }
  }, [open])
  const view = !open ? null : edited ? 'editor' : step
  useEffect(() => {
    if (!view || view === 'foto') return
    // En el celular, entrar al campo abriría el teclado encima de todo
    const field = view === 'form' && window.matchMedia('(pointer: fine)').matches ? card.current?.querySelector('textarea') : null
    ;(field ?? card.current)?.focus({ preventScroll: true })
    field?.setSelectionRange(field.value.length, field.value.length)
  }, [view])

  // Esc cierra (o sale del editor) y Tab se queda dentro
  useEffect(() => {
    if (!view || view === 'foto') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        if (view === 'editor') setEditing(null)
        else if (!sending) close()
        return
      }
      if (e.key !== 'Tab' || !card.current) return
      const items = Array.from(card.current.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not(:disabled), a[href]')).filter(el => el.offsetParent)
      if (!items.length) return
      const first = items[0], last = items[items.length - 1], at = document.activeElement
      if (e.shiftKey ? at === first || at === card.current : at === last) { e.preventDefault(); (e.shiftKey ? last : first).focus() }
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [view, sending, close])

  if (!view) return null
  if (view === 'foto') return createPortal(<div className={s.shot} data-observation role="status"><span>Tomando la foto…</span></div>, document.body)

  const title = `${ids}-title`
  const change = (id: string, marks: (m: Mark[]) => Mark[]) => setPhotos(ps => ps.map(p => (p.id === id ? { ...p, marks: marks(p.marks) } : p)))
  const mac = /Mac/.test(navigator.platform)

  return createPortal(
    <div className="modal" data-observation onMouseDown={e => { if (e.target === e.currentTarget && !sending && view !== 'editor') close() }}>
      <div key={view} ref={card} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={title}
        className={`modal-card ${view === 'editor' ? s.editor : view === 'gracias' ? s.thanks : s.card}`}>
        {edited ? (
          <PhotoEditor photo={edited} titleId={title} onChange={marks => change(edited.id, marks)} onDone={() => setEditing(null)} />
        ) : view === 'gracias' ? (
          <div className={s.thanksBody}>
            <span className={s.okMark} aria-hidden="true"><Check size={24} /></span>
            <h3 id={title}>Gracias, ya la recibimos</h3>
            <p>Revisamos todas las observaciones. Si necesitamos saber algo más, te escribimos.</p>
            <div className={s.thanksActions}>
              <button type="button" className="btn btn-ghost" onClick={() => setStep('form')}>Enviar otra</button>
              <button type="button" className="btn btn-primary" onClick={close}>Cerrar</button>
            </div>
          </div>
        ) : (
          <form onSubmit={send} noValidate>
            <div className="modal-head">
              <h3 id={title}>Observaciones</h3>
              <button type="button" className="modal-close btn-icon" onClick={close} aria-label="Cerrar" disabled={sending}><X size={18} aria-hidden="true" /></button>
            </div>
            <div className="modal-body">
              <div className={s.kinds} role="group" aria-label="Qué quieres contarnos">
                {KINDS.map(k => (
                  <button key={k.value} type="button" className={s.kind} aria-pressed={kind === k.value} onClick={() => setKind(k.value)}>
                    <k.icon size={17} aria-hidden="true" />{k.label}
                  </button>
                ))}
              </div>
              <label className={s.label} htmlFor={`${ids}-body`}>{copy.ask}</label>
              <textarea id={`${ids}-body`} className={s.text} value={body} maxLength={MAX_OBSERVATION} placeholder={copy.hint} onChange={e => setBody(e.target.value)} />

              <div className={s.label} id={`${ids}-photos`}>Fotos <span>{photos.length ? `${photos.length} de ${MAX_PHOTOS}` : `opcional, hasta ${MAX_PHOTOS}`}</span></div>
              <div className={s.add}>
                <button type="button" className="btn btn-ghost" onClick={capture} disabled={full || sending}><Camera size={17} aria-hidden="true" />Capturar pantalla</button>
                <button type="button" className="btn btn-ghost" onClick={() => files.current?.click()} disabled={full || sending}>
                  <ImagePlus size={17} aria-hidden="true" /><span className={s.wide}>Subir foto</span><span className={s.narrow}>Agregar foto</span>
                </button>
                <input ref={files} type="file" accept="image/*" multiple hidden onChange={e => { const list = [...(e.target.files ?? [])]; e.target.value = ''; void addFiles(list) }} />
              </div>
              <p className={`${s.hint} ${s.wide}`}>También puedes pegar una captura con {mac ? 'Cmd' : 'Ctrl'}+V.</p>
              {photos.length + adding > 0 && (
                <ul className={s.photos} aria-labelledby={`${ids}-photos`}>
                  {photos.map((p, i) => (
                    <li key={p.id}>
                      <button type="button" className={s.thumb} onClick={() => setEditing(p.id)} disabled={sending} aria-label={`Marcar o tapar algo en la foto ${i + 1}`}>
                        <MarkedPhoto src={p.url} marks={p.marks} alt="" />
                      </button>
                      <div className={s.thumbTools}>
                        <button type="button" onClick={() => setEditing(p.id)} disabled={sending} tabIndex={-1}><Pencil size={14} aria-hidden="true" />Marcar o tapar</button>
                        <button type="button" disabled={sending} aria-label={`Quitar la foto ${i + 1}`} title="Quitar la foto"
                          onClick={() => { forget([p]); setPhotos(ps => ps.filter(x => x.id !== p.id)); card.current?.focus() }}><Trash2 size={15} aria-hidden="true" /></button>
                      </div>
                    </li>
                  ))}
                  {Array.from({ length: adding }, (_, i) => <li key={i} aria-hidden="true"><Sk h={98} r={6} /></li>)}
                </ul>
              )}
              <p className={s.privacy}>La foto puede mostrar datos de tus clientes; solo la ve el equipo de Matices. También nos llega en qué pantalla estabas y desde qué equipo.</p>
              <p className={`${s.help} ${s.narrow}`}>¿Necesitas ayuda ahora? <a href="/inicio/contacto" target="_blank" rel="noopener">Escríbenos</a></p>
              {error && <p className="field-error" role="alert">{error}</p>}
            </div>
            <div className={`modal-foot ${s.foot}`}>
              <p className={`${s.help} ${s.wide}`}>¿Necesitas ayuda ahora?<br /><a href="/inicio/contacto" target="_blank" rel="noopener">Escríbenos</a></p>
              <button type="button" className="btn btn-ghost" onClick={() => { reset(); onClose() }} disabled={sending}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={!ready || sending}>{sending ? 'Enviando…' : 'Enviar'}</button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  )
}
