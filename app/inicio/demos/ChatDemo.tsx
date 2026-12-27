'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CheckCheck, FileText, SendHorizontal } from 'lucide-react'
import { initials, money } from './shared'
import s from './chatDemo.module.css'

/**
 * Demo de WhatsApp: la bandeja de la tienda, el chat y la ficha del cliente a
 * un lado. Se contesta escribiendo, con una respuesta rápida o mandando la
 * cotización, y el cliente responde. Datos de ejemplo: nada se envía.
 */

type Msg = { from: 'client' | 'store'; text: string; quote?: { folio: number; amount: number } }
type Chat = {
  id: string; name: string; time: string; unread: number
  sub: string; stage: string; next: string; history: [string, string][]
  msgs: Msg[]; quick: { label: string; text: string; answer: string }[]
  quote: { folio: number; amount: number; text: string; answer: string }
}

const CHATS: Chat[] = [
  {
    id: 'karen', name: 'Karen López', time: '10:24', unread: 1, sub: 'Hogar · Puebla', stage: 'Contactado', next: 'Mandarle precio, hoy',
    history: [['Ayer', 'Llamada: va a pintar su sala'], ['Hace 5 días', 'Llegó por Facebook']],
    msgs: [{ from: 'client', text: 'Hola, ¿tienen vinílica blanca en cubeta?' }],
    quick: [
      { label: 'Sí tenemos', text: '¡Hola, Karen! Sí, tenemos de 19 litros. ¿Cuántos metros vas a pintar?', answer: 'Son como 60 metros. ¿Me pasas el precio?' },
      { label: 'Horario', text: 'Abrimos de lunes a sábado, de 9 a 7. Aquí te esperamos.', answer: 'Perfecto, paso en la tarde.' },
    ],
    quote: { folio: 131, amount: 4850, text: 'Aquí está tu cotización, Karen. Cualquier duda, aquí estamos.', answer: '¡Muchas gracias! La apartas, por favor.' },
  },
  {
    id: 'rios', name: 'Constructora Ríos', time: '9:58', unread: 0, sub: 'Constructora · Atlixco', stage: 'Cotización', next: 'Confirmar cotización, mañana',
    history: [['Hace 2 días', 'Cotización 124 enviada'], ['Hace 3 semanas', 'Compró 20 cubetas']],
    msgs: [
      { from: 'client', text: 'Buen día, ¿la cotización de ayer trae el flete?' },
      { from: 'store', text: 'Buen día. No, se la agrego y se la mando otra vez.' },
      { from: 'client', text: 'Va, quedo al pendiente.' },
    ],
    quick: [
      { label: 'En un momento', text: 'Se la mando en un momento, ya con el flete.', answer: 'Gracias, aquí espero.' },
      { label: 'Día de entrega', text: '¿Qué día le queda bien la entrega?', answer: 'El jueves temprano, antes de las 11.' },
    ],
    quote: { folio: 132, amount: 28640, text: 'Aquí va con el flete incluido.', answer: 'Autorizada. ¿A qué cuenta deposito?' },
  },
  {
    id: 'solis', name: 'Arq. Andrea Solís', time: 'Ayer', unread: 1, sub: 'Arquitecta · Cholula', stage: 'Cliente', next: 'Visitar la obra, el viernes',
    history: [['Hace 1 mes', 'Compró esmalte y selladores'], ['Hace 2 meses', 'Visita a su despacho']],
    msgs: [{ from: 'client', text: '¿Me pueden igualar este color para la fachada?' }],
    quick: [
      { label: 'Sí igualamos', text: 'Claro, arquitecta. ¿Nos trae una muestra a la tienda?', answer: 'Sí, la llevo mañana al mediodía.' },
      { label: '¿Cuántos metros?', text: 'Sí se puede. ¿Cuántos metros mide la fachada?', answer: 'Son 180 metros, a dos manos.' },
    ],
    quote: { folio: 133, amount: 12390, text: 'Le dejo la cotización para la fachada, arquitecta.', answer: 'Excelente, la reviso con mi cliente y le confirmo.' },
  },
]
const REPLY_MS = 1400
const ANY_ANSWER = 'Gracias, me sirve mucho.'

export function ChatDemo() {
  const [open, setOpen] = useState(CHATS[0].id)
  /** En el celular se ve el chat o la lista, como en la app; empieza en el chat, listo para contestar. */
  const [inChat, setInChat] = useState(true)
  const [added, setAdded] = useState<Record<string, Msg[]>>({})
  const [seen, setSeen] = useState([CHATS[0].id])
  const [writing, setWriting] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const thread = useRef<HTMLDivElement>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const chat = CHATS.find(c => c.id === open) ?? CHATS[0]
  const msgsOf = (c: Chat) => [...c.msgs, ...(added[c.id] ?? [])]
  const msgs = msgsOf(chat)
  const quoted = msgs.some(m => m.quote)
  const busy = writing === chat.id

  // Lo último siempre a la vista, moviendo solo el chat (no la página)
  useEffect(() => {
    const el = thread.current
    if (el) el.scrollTop = el.scrollHeight
  }, [msgs.length, busy, open])

  const openChat = (id: string) => { setOpen(id); setInChat(true); setDraft(''); setSeen(v => [...v, id]) }
  const add = (id: string, m: Msg) => setAdded(v => ({ ...v, [id]: [...(v[id] ?? []), m] }))
  const sendMsg = (m: Msg, answer: string) => {
    const id = chat.id
    // Si el anterior seguía escribiendo, contesta de una vez: solo hay un temporizador
    if (timer.current) clearTimeout(timer.current)
    add(id, m); setDraft(''); setWriting(id); setSeen(v => [...v, id])
    timer.current = setTimeout(() => { setWriting(null); add(id, { from: 'client', text: answer }) }, REPLY_MS)
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const text = draft.trim()
    if (text) sendMsg({ from: 'store', text }, ANY_ANSWER)
  }

  return (
    <div className={`${s.wa} ${inChat ? s.inChat : ''}`} data-demo="chat">
      <div className={s.list}>
        {CHATS.map(c => {
          const last = msgsOf(c).at(-1)
          const unread = seen.includes(c.id) ? 0 : c.unread
          return (
            <button key={c.id} type="button" className={s.conv} aria-pressed={c.id === chat.id} onClick={() => openChat(c.id)} data-demo-chat={c.id}>
              <span className={s.av} aria-hidden="true">{initials(c.name)}</span>
              <span className={s.convText}><b>{c.name}</b><small>{last?.from === 'store' && 'Tú: '}{last?.quote ? `Cotización ${last.quote.folio}` : last?.text}</small></span>
              <span className={s.convMeta}><small>{c.time}</small>{unread > 0 && <i aria-label={`${unread} sin leer`}>{unread}</i>}</span>
            </button>
          )
        })}
      </div>

      <div className={s.chat}>
        <div className={s.head}>
          <button type="button" className={s.back} onClick={() => setInChat(false)} aria-label="Volver a los chats"><ArrowLeft aria-hidden="true" /></button>
          <span><b>{chat.name}</b><small>{chat.sub}</small></span>
        </div>
        <div ref={thread} className={s.thread} role="log" aria-label={`Chat con ${chat.name}`}>
          {msgs.map((m, i) => (
            <div key={`${chat.id}-${i}`} className={m.from === 'store' ? s.out : s.in}>
              {m.quote && (
                <span className={s.file}><em aria-hidden="true">PDF</em><span><b>Cotización {m.quote.folio}</b>{money(m.quote.amount)}</span></span>
              )}
              {m.text}{m.from === 'store' && <CheckCheck className={s.ticks} aria-label="Leído" />}
            </div>
          ))}
          {busy && <div className={`${s.in} ${s.typing}`} role="status" aria-label={`${chat.name} está escribiendo`}><i /><i /><i /></div>}
        </div>
        <div className={s.quick}>
          <button type="button" className={s.quoteBtn} disabled={busy || quoted} onClick={() => sendMsg({ from: 'store', text: chat.quote.text, quote: chat.quote }, chat.quote.answer)} data-demo-quote>
            <FileText aria-hidden="true" />{quoted ? 'Cotización enviada' : 'Mandar cotización'}
          </button>
          {chat.quick.map(q => (
            <button key={q.label} type="button" disabled={busy || msgs.some(m => m.text === q.text)} onClick={() => sendMsg({ from: 'store', text: q.text }, q.answer)}>{q.label}</button>
          ))}
        </div>
        <form className={s.write} onSubmit={submit}>
          <input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Escribe un mensaje" aria-label="Mensaje" maxLength={300} autoComplete="off" />
          <button type="submit" disabled={!draft.trim() || busy} aria-label="Enviar"><SendHorizontal aria-hidden="true" /></button>
        </form>
      </div>

      <div className={s.card}>
        <b className={s.cardTitle}>Su ficha</b>
        <dl>
          <div><dt>En qué va</dt><dd><span className={s.stage}>{quoted && chat.stage !== 'Cliente' ? 'Cotización' : chat.stage}</span></dd></div>
          <div><dt>Qué sigue</dt><dd>{quoted ? 'Confirmar cotización, en 2 días' : chat.next}</dd></div>
        </dl>
        <b className={s.cardSub}>Historial</b>
        <ul>
          {quoted && <li><span>Hoy</span>Cotización {chat.quote.folio} enviada, {money(chat.quote.amount)}</li>}
          {chat.history.map(([when, what]) => <li key={what}><span>{when}</span>{what}</li>)}
        </ul>
      </div>
    </div>
  )
}
