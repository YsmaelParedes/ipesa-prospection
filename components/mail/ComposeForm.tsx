'use client'

import { useEffect, useRef, useState } from 'react'
import { CalendarClock, ChevronDown, ExternalLink, FileText, Paperclip, PenLine, Send, Trash2, X } from 'lucide-react'
import { fileSize, scheduleOptions, withSignature } from '@/lib/mail/client'
import {
  addFiles, discardCompose, removeFile, scheduleCompose, sendCompose, sendProblem, setComposeError, updateCompose, type ComposeWindow,
} from '@/lib/mail/composeStore'
import type { MailProvider } from '@/lib/mailAccess'
import { LaterOptions } from './LaterMenu'
import { PopMenu } from './PopMenu'
import { RecipientInput } from './RecipientInput'
import s from './compose.module.css'
import m from './menu.module.css'

const savedLabel = (w: ComposeWindow, provider: MailProvider) => {
  if (w.status === 'saving') return 'Guardando…'
  if (w.status === 'error') return w.error ?? 'No se pudo guardar el borrador'
  if (w.status === 'saved' && w.savedAt) {
    const t = new Date(w.savedAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false })
    return provider === 'google' ? 'Borrador guardado' : `Borrador guardado a las ${t}`
  }
  return ''
}

/**
 * Los campos de un correo (Para, Cc, Cco, Asunto, texto, adjuntos) y sus
 * botones. Gmail: Enviar abajo, como su ventana flotante. Outlook: Enviar y
 * Descartar arriba, como su panel de lectura.
 */
export function ComposeForm({ win, provider, me, signature, onPopOut }: {
  win: ComposeWindow
  provider: MailProvider
  me: string
  signature: string
  /** Outlook dentro del panel de lectura: abrir en una ventana aparte. */
  onPopOut?: () => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const textArea = useRef<HTMLTextAreaElement>(null)
  const [menu, setMenu] = useState<null | 'more' | 'schedule'>(null)
  const outlook = provider === 'microsoft'
  const k = win.key

  useEffect(() => {
    if (win.focus === 'text' && textArea.current) {
      textArea.current.focus()
      textArea.current.setSelectionRange(0, 0)
      textArea.current.scrollTop = 0
    }
    // Solo al abrir la ventana
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k])

  const ccToggles = (
    <span className={s.ccToggles}>
      {!win.showCc && <button type="button" onClick={e => { e.stopPropagation(); updateCompose(k, { showCc: true }) }}>{outlook ? 'CC' : 'Cc'}</button>}
      {!win.showBcc && <button type="button" onClick={e => { e.stopPropagation(); updateCompose(k, { showBcc: true }) }}>{outlook ? 'CCO' : 'Cco'}</button>}
    </span>
  )

  const insertSignature = () => {
    const sig = withSignature(signature)
    if (!sig || win.text.includes(sig.trim())) return
    updateCompose(k, { text: `${win.text.replace(/\s+$/, '')}${sig}` })
  }

  const send = () => { sendCompose(k) }
  const status = savedLabel(win, provider)

  const openMore = () => {
    // Sin destinatarios no hay nada que programar: se dice antes de abrir el menú
    const problem = sendProblem(win)
    if (problem) return setComposeError(k, problem)
    setMenu(v => v ? null : 'more')
  }

  const sendButton = (
    <PopMenu open={!!menu} onClose={() => setMenu(null)} label="Opciones de envío" up={!outlook} width={menu === 'schedule' ? 290 : 220}
      button={(
        <span className={s.sendGroup}>
          <button type="button" className={`btn btn-primary ${s.send}`} onClick={send}>
            {outlook && <Send size={16} aria-hidden="true" />}Enviar
          </button>
          <button type="button" className={`btn btn-primary ${s.sendMore}`} aria-label="Más opciones de envío" title="Más opciones de envío" aria-expanded={!!menu} onClick={openMore}>
            <ChevronDown size={16} strokeWidth={2.4} />
          </button>
        </span>
      )}>
      {menu === 'more' ? (
        <button type="button" role="menuitem" className={m.item} onClick={() => setMenu('schedule')}>
          <CalendarClock size={17} aria-hidden="true" />Programar envío
        </button>
      ) : (
        <LaterOptions title="Programar envío" options={scheduleOptions()} onPick={at => { setMenu(null); void scheduleCompose(k, at) }} />
      )}
    </PopMenu>
  )

  return (
    <div className={`${s.form} ${outlook ? s.formOutlook : ''}`} data-private
      onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); send() } }}>
      {outlook && (
        <div className={s.outlookTop}>
          {sendButton}
          <button type="button" className="btn btn-ghost" onClick={() => void discardCompose(k)}>Descartar</button>
          <span className={s.saved} role="status">{status}</span>
          {onPopOut && (
            <button type="button" className={s.ib} title="Abrir en una ventana aparte" aria-label="Abrir en una ventana aparte" onClick={onPopOut}>
              <ExternalLink size={17} />
            </button>
          )}
        </div>
      )}
      <div className={s.fields}>
        {outlook && <div className={s.fromRow}><span className={s.fieldLabel}>De</span><strong>{me}</strong></div>}
        <RecipientInput label="Para" value={win.to} onChange={to => updateCompose(k, { to })} autoFocus={win.focus === 'to'} after={ccToggles} outlook={outlook} />
        {win.showCc && <RecipientInput label={outlook ? 'CC' : 'Cc'} value={win.cc} onChange={cc => updateCompose(k, { cc })} outlook={outlook} />}
        {win.showBcc && <RecipientInput label={outlook ? 'CCO' : 'Cco'} value={win.bcc} onChange={bcc => updateCompose(k, { bcc })} outlook={outlook} />}
        <div className={`${s.field} ${s.subjectField}`}>
          <input className={s.subject} value={win.subject} onChange={e => updateCompose(k, { subject: e.target.value })}
            placeholder={outlook ? 'Agregar un asunto' : 'Asunto'} aria-label="Asunto" maxLength={900} />
        </div>
      </div>
      <textarea
        ref={textArea}
        className={s.text}
        value={win.text}
        onChange={e => updateCompose(k, { text: e.target.value })}
        aria-label="Mensaje"
        placeholder={win.mode === 'new' ? '' : 'Escribe tu respuesta'}
      />
      {win.mode !== 'new' && (
        <p className={s.quoteNote}>{win.mode === 'forward' ? 'Abajo va el correo que reenvías.' : 'Abajo va el correo al que respondes.'}</p>
      )}
      {win.files.length > 0 && (
        <ul className={s.files}>
          {win.files.map(f => (
            <li key={f.id} className={s.file}>
              <FileText size={15} aria-hidden="true" />
              <strong>{f.name}</strong>
              {f.kind === 'uploading' ? <span className={s.uploading} aria-label="Subiendo" /> : <span>({fileSize(f.size)})</span>}
              {f.kind !== 'original' && (
                <button type="button" className={s.fileX} aria-label={`Quitar ${f.name}`} onClick={() => removeFile(k, f.id)}><X size={15} /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      {win.error && win.status !== 'saving' && <p className={s.error} role="alert">{win.error}</p>}
      <div className={s.bottom}>
        {!outlook && sendButton}
        <button type="button" className={s.ib} title="Adjuntar archivos" aria-label="Adjuntar archivos" onClick={() => fileInput.current?.click()}>
          <Paperclip size={18} />
        </button>
        {signature.trim() && (
          <button type="button" className={s.ib} title="Insertar firma" aria-label="Insertar firma" onClick={insertSignature}>
            <PenLine size={18} />
          </button>
        )}
        {!outlook && <span className={s.saved} role="status">{status}</span>}
        {!outlook && (
          <button type="button" className={s.ib} title="Descartar borrador" aria-label="Descartar borrador" onClick={() => void discardCompose(k)}>
            <Trash2 size={18} />
          </button>
        )}
        <input ref={fileInput} type="file" multiple hidden onChange={e => { if (e.target.files?.length) void addFiles(k, e.target.files); e.target.value = '' }} />
      </div>
    </div>
  )
}
