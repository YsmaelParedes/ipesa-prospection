'use client'

import { useEffect, useRef, useState } from 'react'
import { Archive, ArrowLeft, CalendarPlus, FileText, Flag, Inbox, Mail, Paperclip, Reply, Star, Tag, UserRound } from 'lucide-react'
import { SiGmail } from '@icons-pack/react-simple-icons'
import { SAMPLE_MAILS, SAMPLE_SIGNATURE, type SampleMail } from './mailSample'
import { initials, useToast } from './shared'
import s from './mailDemo.module.css'

/**
 * Demo de Correo: la misma bandeja con la forma de Gmail (lista y luego la
 * conversación) o de Outlook (lista y panel de lectura). Se puede responder,
 * archivar y deshacer; nada se envía.
 */

type Provider = 'google' | 'microsoft'
type Box = { read: string[]; starred: string[]; archived: string[]; sent: Record<string, string> }

/** Lo que tarda en salir un correo, para alcanzar a deshacerlo (como en la app). */
const UNDO_SECONDS = 5
const TABS = { google: ['Principal', 'Promociones'], microsoft: ['Prioritarios', 'Otros'] } as const

const toggle = (list: string[], id: string) => list.includes(id) ? list.filter(x => x !== id) : [...list, id]
const preview = (m: SampleMail) => m.body[1] ?? m.body[0]

export function MailDemo() {
  const [provider, setProvider] = useState<Provider>('google')
  const [main, setMain] = useState(true)
  const [open, setOpen] = useState<string | null>(null)
  const [box, setBox] = useState<Box>({ read: [], starred: SAMPLE_MAILS.filter(m => m.starred).map(m => m.id), archived: [], sent: {} })
  const [draft, setDraft] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { show, node } = useToast()
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const google = provider === 'google'
  const inbox = SAMPLE_MAILS.filter(m => !box.archived.includes(m.id))
  const list = inbox.filter(m => m.main === main)
  const mail = SAMPLE_MAILS.find(m => m.id === open) ?? null
  const unread = (m: SampleMail) => !!m.unread && !box.read.includes(m.id)
  const otherUnread = inbox.filter(m => !m.main && unread(m)).length

  /** El aviso de abajo: se quita solo y, si se puede, lleva «Deshacer». */
  const notify = (text: string, seconds: number, undo?: () => void, after?: () => void) => {
    if (timer.current) clearTimeout(timer.current)
    setNotice({ text, undo })
    timer.current = setTimeout(() => { setNotice(null); after?.() }, seconds * 1000)
  }
  const undo = () => {
    if (timer.current) clearTimeout(timer.current)
    notice?.undo?.()
    setNotice(null)
  }

  const read = (m: SampleMail) => {
    setOpen(m.id); setDraft(null)
    if (unread(m)) setBox(v => ({ ...v, read: [...v.read, m.id] }))
  }
  const close = () => { setOpen(null); setDraft(null) }
  const archive = (m: SampleMail) => {
    setBox(v => ({ ...v, archived: [...v.archived, m.id] }))
    close()
    notify('Conversación archivada.', UNDO_SECONDS, () => { setBox(v => ({ ...v, archived: v.archived.filter(x => x !== m.id) })); setOpen(m.id) })
  }
  const answer = (m: SampleMail) => setDraft(`${m.reply}\n\n${SAMPLE_SIGNATURE}`)
  const send = (m: SampleMail) => {
    const text = draft?.trim()
    if (!text) return
    setBox(v => ({ ...v, sent: { ...v.sent, [m.id]: text } })); setDraft(null)
    notify('Enviando…', UNDO_SECONDS,
      () => { setBox(v => { const sent = { ...v.sent }; delete sent[m.id]; return { ...v, sent } }); setOpen(m.id); setDraft(text) },
      () => notify('Mensaje enviado (de ejemplo).', 3))
  }

  const star = (m: SampleMail) => {
    const on = box.starred.includes(m.id)
    const label = google ? 'Destacar' : 'Marcar'
    return (
      <button type="button" className={`${s.star} ${on ? s.starOn : ''}`} aria-pressed={on} title={label} aria-label={`${label}: ${m.subject}`}
        onClick={() => setBox(v => ({ ...v, starred: toggle(v.starred, m.id) }))}>
        {google ? <Star aria-hidden="true" /> : <Flag aria-hidden="true" />}
      </button>
    )
  }

  /** Lo que Matices agrega a cada correo: recordatorio y, si está en Contactos, cotización. */
  const crm = (m: SampleMail) => (
    <>
      <span className={s.sep} />
      <button type="button" className={s.cmd} onClick={() => show('En Matices se abre un recordatorio con el asunto')}><CalendarPlus aria-hidden="true" />Agenda</button>
      {m.contact && <button type="button" className={s.cmd} onClick={() => show(`En Matices se abre una cotización para ${m.from}`)}><FileText aria-hidden="true" />Cotizar</button>}
    </>
  )

  const conversation = (m: SampleMail) => (
    <div className={s.conv}>
      <h4 className={s.title}>{m.subject}</h4>
      {m.contact && (
        <div className={s.banner}>
          <UserRound aria-hidden="true" /><span>{m.from} está en tus Contactos</span>
          <button type="button" onClick={() => show(`En Matices se abre la ficha de ${m.from}`)}>Abrir ficha</button>
        </div>
      )}
      <article className={s.msg}>
        <header><span className={s.av} aria-hidden="true">{initials(m.from)}</span><strong>{m.from}<small>Para: yo</small></strong><time>{m.time}</time></header>
        {m.body.map(p => <p key={p}>{p}</p>)}
        {m.file && <span className={s.file}><Paperclip aria-hidden="true" />{m.file.name}<small>{m.file.size}</small></span>}
      </article>
      {box.sent[m.id] && (
        <article className={s.msg}>
          <header><span className={`${s.av} ${s.avMe}`} aria-hidden="true">SR</span><strong>Yo<small>Para: {m.from}</small></strong><time>Ahora</time></header>
          <p className={s.pre}>{box.sent[m.id]}</p>
        </article>
      )}
      {draft !== null ? (
        <form className={s.compose} onSubmit={e => { e.preventDefault(); send(m) }}>
          <label htmlFor="demo-correo">Responder a {m.from}</label>
          <textarea id="demo-correo" value={draft} onChange={e => setDraft(e.target.value)} rows={6} autoFocus data-demo-reply />
          <div>
            <button type="submit" className={`${s.primary} ${s.press}`} disabled={!draft.trim()} data-demo-send>Enviar</button>
            <button type="button" className={s.cmd} onClick={() => setDraft(null)}>Descartar</button>
          </div>
        </form>
      ) : !box.sent[m.id] && (
        <button type="button" className={`${s.replyBtn} ${s.press}`} onClick={() => answer(m)} data-demo-answer><Reply aria-hidden="true" />Responder</button>
      )}
    </div>
  )

  const tabs = (
    <div className={google ? s.tabs : s.otabs} role="group" aria-label={google ? 'Pestañas de Recibidos' : 'Bandeja de entrada'}>
      {TABS[provider].map((label, i) => {
        const on = main === (i === 0)
        return (
          <button key={label} type="button" aria-pressed={on} onClick={() => setMain(i === 0)}>
            {google && (i === 0 ? <Inbox aria-hidden="true" /> : <Tag aria-hidden="true" />)}{label}
            {i === 1 && !on && otherUnread > 0 && <small>{google ? `${otherUnread} ${otherUnread === 1 ? 'nuevo' : 'nuevos'}` : otherUnread}</small>}
          </button>
        )
      })}
    </div>
  )
  const empty = <p className={s.empty}>No te falta nada por atender.</p>

  const gmail = mail ? (
    <div className={`${s.panel} ${s.tall}`}>
      <div className={s.toolbar}>
        <button type="button" className={s.cmd} onClick={close}><ArrowLeft aria-hidden="true" />Recibidos</button>
        <button type="button" className={s.cmd} onClick={() => archive(mail)}><Archive aria-hidden="true" />Archivar</button>
        {crm(mail)}
      </div>
      {conversation(mail)}
    </div>
  ) : (
    <div className={`${s.panel} ${s.tall}`}>
      {tabs}
      {list.length ? (
        <ul className={s.rows}>
          {list.map(m => (
            <li key={m.id} className={unread(m) ? s.unread : undefined}>
              {star(m)}
              <button type="button" className={s.row} onClick={() => read(m)} data-demo-mail={m.id}>
                <span className={s.from}>{m.from}{box.sent[m.id] && ', yo'}</span>
                <span className={s.mid}>{m.contact && <em>Contacto</em>}<b>{m.subject}</b><span> · {preview(m)}</span></span>
                <span className={s.when}>{m.time}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : empty}
    </div>
  )

  const groups = (['Hoy', 'Ayer'] as const).map(day => ({ day, mails: list.filter(m => m.day === day) })).filter(g => g.mails.length)
  const outlook = (
    <>
      <div className={`${s.panel} ${s.toolbar} ${s.ribbon}`}>
        <button type="button" className={s.cmd} disabled={!mail} onClick={() => mail && archive(mail)}><Archive aria-hidden="true" />Archivar</button>
        <button type="button" className={s.cmd} disabled={!mail || draft !== null || !!box.sent[mail.id]} onClick={() => mail && answer(mail)}><Reply aria-hidden="true" />Responder</button>
        {mail && crm(mail)}
      </div>
      <div className={`${s.split} ${mail ? s.reading : ''}`}>
        <div className={`${s.panel} ${s.olist}`}>
          {tabs}
          {groups.length ? groups.map(g => (
            <section key={g.day} aria-label={g.day}>
              <div className={s.group}>{g.day}</div>
              <ul>
                {g.mails.map(m => (
                  <li key={m.id} className={`${s.oitem} ${unread(m) ? s.ounread : ''} ${open === m.id ? s.oon : ''}`}>
                    <button type="button" className={s.orow} aria-current={open === m.id || undefined} onClick={() => read(m)} data-demo-mail={m.id}>
                      <span className={s.av} aria-hidden="true">{initials(m.from)}</span>
                      <span className={s.oText}><strong>{m.from}</strong><b>{m.subject}</b><span>{preview(m)}</span></span>
                      <time>{m.time}</time>
                    </button>
                    {star(m)}
                  </li>
                ))}
              </ul>
            </section>
          )) : empty}
        </div>
        <div className={`${s.panel} ${s.pane}`}>
          {mail ? (
            <>
              <button type="button" className={`${s.cmd} ${s.back}`} onClick={close}><ArrowLeft aria-hidden="true" />Bandeja de entrada</button>
              {conversation(mail)}
            </>
          ) : <div className={s.none}><Mail aria-hidden="true" /><span>Elige un correo para leerlo</span></div>}
        </div>
      </div>
    </>
  )

  return (
    <div className={s.demo} data-demo="mail">
      {node}
      <div className={s.top}>
        <span id="demo-correo-cuenta">Si conectas</span>
        <div className={s.switch} role="group" aria-labelledby="demo-correo-cuenta">
          <button type="button" className={s.press} aria-pressed={google} onClick={() => setProvider('google')} data-demo-provider="google"><SiGmail size={16} color="default" title="" aria-hidden />Gmail</button>
          <button type="button" className={s.press} aria-pressed={!google} onClick={() => setProvider('microsoft')} data-demo-provider="microsoft"><Mail className={s.blue} aria-hidden="true" />Outlook</button>
        </div>
        <span className={s.topNote}>{google ? 'Se ve como Gmail: pestañas y estrellas.' : 'Se ve como Outlook: prioritarios y panel de lectura.'}</span>
      </div>
      {google ? gmail : outlook}
      <div className={s.dock} role="status">
        {notice && <div className={s.notice}><span>{notice.text}</span>{notice.undo && <button type="button" onClick={undo}>Deshacer</button>}</div>}
      </div>
    </div>
  )
}
