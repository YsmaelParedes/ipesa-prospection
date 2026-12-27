'use client'

import { useEffect, useReducer, useRef } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Minus, Plus } from 'lucide-react'
import { EVENTS, trackAttrs } from '@/lib/analytics'
import { demoUsed, initials, money } from '../demos/shared'
import h from './home.module.css'

/**
 * Un día en la tienda: una sola historia en cuatro pantallas. Llamas a un
 * cliente, le cotizas, te compra por WhatsApp y ves esa misma venta como
 * administrador. Lo que la persona hace en un paso sale en el siguiente.
 * Datos de ejemplo: nada se guarda ni se envía.
 */

type Step = 1 | 2 | 3 | 4
type Client = { id: string; name: string; sub: string; tag: 'Vencido' | 'Hoy' | 'Nuevo'; history: [string, string][] }

const CLIENTS: Client[] = [
  { id: 'jp', name: 'José Pérez', sub: 'Pintor · quiere precio de cubetas', tag: 'Vencido', history: [['Hace 4 días', 'Llamada: va a pintar 12 casas'], ['Hace 9 días', 'Llegó recomendado']] },
  { id: 'fa', name: 'Ferretería Arce', sub: 'Atlixco · volver a llamar', tag: 'Hoy', history: [['Ayer', 'Llamada: quiere surtir brochas'], ['Hace 2 meses', 'Compró 12 cubetas']] },
  { id: 'pl', name: 'Pinturas La Luz', sub: 'Puebla · confirmar pedido', tag: 'Hoy', history: [['Hace 3 días', 'Pidió lista de precios'], ['Hace 1 mes', 'Compró selladores']] },
  { id: 'hs', name: 'Hotel Sol', sub: 'Puebla · prospecto', tag: 'Nuevo', history: [['Hoy', 'Se agregó desde tu Excel'], ['Hoy', 'Zona: Puebla centro']] },
  { id: 'jr', name: 'José Ramírez', sub: 'San Andrés · pintor', tag: 'Nuevo', history: [['Hoy', 'Se agregó desde tu Excel'], ['Hoy', 'Zona: San Andrés']] },
]
const TAG_TONE = { Vencido: h.late, Hoy: h.today, Nuevo: h.fresh }

/** Cada resultado y cuándo sugiere volver la app. */
const RESULTS = { 'Sin contacto': 'mañana', Contactado: 'en 3 días', 'Cotización': 'en 2 días', Venta: 'en 30 días', 'No interesado': 'en 90 días' } as const
type Result = keyof typeof RESULTS

const PRODUCTS = [
  { name: 'Vinílica Premium blanca 19 L', price: 1890 },
  { name: 'Sellador acrílico 19 L', price: 1240 },
  { name: 'Rodillo de felpa 9"', price: 145 },
  { name: 'Impermeabilizante 5 años 19 L', price: 2150 },
]
/** El último no viene en la cotización: se ofrece porque ya se le había cotizado. */
const EXTRA = PRODUCTS.length - 1
const IVA = 0.16
const CALL_GOAL = 30
const SALES_GOAL = 2
const REPLY_MS = 1500

type State = {
  step: Step; reached: Step
  done: string[]; picked: string | null; result: Result | null; note: string; calls: number
  client: string; qty: number[]; folio: number
  replied: boolean
  /** La cotización actual ya se vendió; `mine`: porque la persona la marcó, no por brincarse al final. */
  sold: boolean; mine: boolean; sales: number
}
const START: State = {
  step: 1, reached: 1, done: [], picked: null, result: null, note: '', calls: 24,
  client: 'José Pérez', qty: [4, 2, 3, 0], folio: 128, replied: false, sold: false, mine: false, sales: 1,
}

type Action =
  | { type: 'go'; step: Step; mine?: boolean }
  | { type: 'pick'; id: string | null }
  | { type: 'result'; result: Result }
  | { type: 'save' }
  | { type: 'qty'; i: number; by: 1 | -1 }
  | { type: 'reply' }
  | { type: 'restart' }

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'go': {
      const next = { ...s, step: a.step, reached: Math.max(s.reached, a.step) as Step, note: '' }
      // Al llegar a Equipo la venta ya está hecha, también si se brincó hasta ahí
      return a.step === 4 && !s.sold ? { ...next, sold: true, replied: true, mine: !!a.mine, sales: s.sales + 1 } : next
    }
    case 'pick': return { ...s, picked: a.id, result: null, note: '' }
    case 'result': return { ...s, result: a.result }
    case 'save': {
      const c = CLIENTS.find(x => x.id === s.picked)
      if (!c || !s.result) return s
      const next = { ...s, calls: s.calls + 1, done: [...s.done, c.id], picked: null, result: null }
      if (s.result !== 'Cotización') return { ...next, note: `${c.name}: ${s.result.toLowerCase()}. Vuelve a tu lista ${RESULTS[s.result]}.` }
      // Una cotización nueva empieza su propia historia
      return { ...next, note: '', step: 2, reached: Math.max(s.reached, 2) as Step, client: c.name, folio: s.replied ? s.folio + 1 : s.folio, replied: false, sold: false, mine: false }
    }
    case 'qty': return { ...s, qty: s.qty.map((q, i) => (i === a.i ? Math.min(99, Math.max(i === EXTRA ? 0 : 1, q + a.by)) : q)) }
    case 'reply': return { ...s, replied: true }
    case 'restart': return START
  }
}

const BARS: { label: string; time: string; tone: string }[] = [
  { label: 'Llama', time: '9:05 a. m.', tone: h.bar1 },
  { label: 'Cotiza', time: '9:12 a. m.', tone: h.bar2 },
  { label: 'Vende', time: '11:40 a. m.', tone: h.bar3 },
  { label: 'Revisa', time: '6:00 p. m.', tone: h.bar4 },
]
const STAGE = [h.stage1, h.stage2, h.stage3, h.stage4]

const pct = (calls: number, sales: number) => Math.round(((Math.min(calls / CALL_GOAL, 1) + Math.min(sales / SALES_GOAL, 1)) / 2) * 100)
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function DayDemo() {
  const [s, send] = useReducer(reducer, START)
  const root = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLSpanElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const shown = useRef<Step>(1)

  const total = PRODUCTS.reduce((t, p, i) => t + p.price * s.qty[i], 0) * (1 + IVA)
  const picked = CLIENTS.find(c => c.id === s.picked)
  const list = CLIENTS.filter(c => !s.done.includes(c.id) && (!picked || c.id === picked.id))

  // Al cambiar de paso: el foco pasa a la pantalla nueva y, con las etapas encima (celular y tableta), la vista sube hasta ellas
  useEffect(() => {
    if (shown.current === s.step) return
    shown.current = s.step
    const el = root.current
    if (!el) return
    if (el.contains(document.activeElement) || document.activeElement === document.body) title.current?.focus({ preventScroll: true })
    if (window.matchMedia('(max-width: 900px)').matches && el.getBoundingClientRect().top < 80) {
      anchor.current?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' })
    }
    if (s.step === 4) demoUsed('dayDone')
  }, [s.step])

  // El cliente contesta un momento después de recibir su cotización
  useEffect(() => {
    if (s.step !== 3 || s.replied) return
    const t = setTimeout(() => send({ type: 'reply' }), calm() ? 0 : REPLY_MS)
    return () => clearTimeout(t)
  }, [s.step, s.replied])

  const say = [
    ['Eres Valeria, vendedora', 'Toca a un cliente, elige cómo te fue y guarda. Son tres toques.'],
    [`${s.client} quiere precio`, 'Cambia las cantidades y mira el total. El PDF sale con tu logo.'],
    [s.replied ? 'Ya te contestó' : 'Ya la abrió', 'Contestas desde el WhatsApp de tu tienda, con la cotización a la vista.'],
    ['Ahora eres el dueño', `${s.mine ? 'La venta que acabas de hacer' : 'La venta de Valeria'} ya está aquí. No tuviste que pedir reporte.`],
  ][s.step - 1]
  const screen = ['Hoy', 'Nueva cotización', s.client, 'Equipo hoy'][s.step - 1]

  return (
    <div
      ref={root} id="dia" className={h.day} data-demo="day" data-step={s.step}
      onPointerDownCapture={() => demoUsed('day')} onKeyDownCapture={e => { if (e.key === 'Enter' || e.key === ' ') demoUsed('day') }}
    >
      <span ref={anchor} className={h.dayAnchor} aria-hidden="true" />
      <div className={h.dayLeft}>
        <div className={h.bars} role="group" aria-label="Las cuatro partes del día">
          {BARS.map((b, i) => {
            const n = (i + 1) as Step
            const current = s.step === n
            const passed = n < s.reached || (n === 4 && s.reached === 4 && !current)
            return (
              <button
                key={b.label} type="button" className={`${h.bar} ${b.tone} ${n <= s.reached ? h.barOn : ''}`}
                aria-current={current ? 'step' : undefined} onClick={() => send({ type: 'go', step: n })}
              >
                <span className={h.barText}><b>{b.label}</b><small>{b.time}</small></span>
                <span className={h.barMark}>{current ? <ArrowRight aria-hidden="true" /> : passed && <Check aria-hidden="true" />}</span>
              </button>
            )
          })}
        </div>
        <div className={h.guide} aria-live="polite">
          <p className={h.guideTitle}>{say[0]}</p>
          <p>{say[1]}</p>
        </div>
      </div>

      <div className={`${h.stage} ${STAGE[s.step - 1]}`}>
        <div className={h.app}>
          <div className={h.appHead}>
            <h2 ref={title} tabIndex={-1}>{screen}</h2>
            <span>{s.step === 4 ? 'Tú, administrador' : 'Valeria, vendedora'}</span>
          </div>
          <div className={h.appBody}>
            {s.step === 1 && (
              <div className={`${h.pane} ${h.in}`}>
                <div className={h.goal}>
                  <span>Tu meta · {s.calls}/{CALL_GOAL} llamadas</span>
                  <span className={h.track} aria-hidden="true"><i style={{ width: `${Math.min(100, (s.calls / CALL_GOAL) * 100)}%` }} /></span>
                </div>
                <div className={h.rows}>
                  {list.map((c, i) => (
                    <button
                      key={c.id} type="button" aria-pressed={s.picked === c.id}
                      className={`${h.client} ${!picked && i === 0 ? h.hint : ''}`} onClick={() => send({ type: 'pick', id: c.id })}
                    >
                      <span className={h.av} aria-hidden="true">{initials(c.name)}</span>
                      <span className={h.clientName}><b>{c.name}</b><small>{c.sub}</small></span>
                      <span className={`${h.tag} ${TAG_TONE[c.tag]}`}>{c.tag}</span>
                    </button>
                  ))}
                </div>
                {!picked && list.length > 0 && <p className={h.order}>Primero lo vencido, luego lo de hoy y al final lo nuevo.</p>}
                {s.note && <p className={`${h.note} ${h.in}`} role="status">{s.note}</p>}
                {picked && (
                  <>
                    <div className={`${h.last} ${h.in}`}>
                      <b>Lo último con este cliente</b>
                      <dl>{picked.history.map(([when, what]) => <div key={what}><dt>{when}</dt><dd>{what}</dd></div>)}</dl>
                    </div>
                    <div className={h.in}>
                      <b className={h.ask}>¿Cómo te fue con {picked.name}?</b>
                      <div className={`${h.chips} ${h.chipsGrid}`}>
                        {(Object.keys(RESULTS) as Result[]).map(r => (
                          <button
                            key={r} type="button" aria-pressed={s.result === r}
                            className={`${h.chip} ${!s.result && r === 'Cotización' ? h.hint : ''}`} onClick={() => send({ type: 'result', result: r })}
                          >{r}</button>
                        ))}
                      </div>
                    </div>
                    <button type="button" className={h.textBtn} onClick={() => send({ type: 'pick', id: null })}>Elegir a otro cliente</button>
                  </>
                )}
                {!list.length && (
                  <div className={h.finished}>
                    <b>Terminaste tu lista de hoy.</b>
                    <button type="button" className={`${h.btn} ${h.btnLine}`} onClick={() => send({ type: 'restart' })}>Volver a empezar</button>
                  </div>
                )}
                {s.result && (
                  <div className={`${h.foot} ${h.in}`}>
                    <span>Te sugerimos volver: <b>{RESULTS[s.result]}</b></span>
                    <button type="button" className={`${h.btn} ${h.btnRed} ${h.hint}`} onClick={() => send({ type: 'save' })}>
                      {s.result === 'Cotización' ? 'Guardar y cotizar' : 'Guardar'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {s.step === 2 && (
              <div className={`${h.pane} ${h.paneTight} ${h.in}`}>
                <p className={h.quoteFor}>Para <b>{s.client}</b> · con tu último precio</p>
                {PRODUCTS.map((p, i) => s.qty[i] > 0 && (
                  <div key={p.name} className={h.line}>
                    <span className={h.lineName}><b>{p.name}</b><small>{money(p.price)} c/u</small></span>
                    <span className={h.stepper}>
                      <button type="button" aria-label={`Quitar uno de ${p.name}`} disabled={i !== EXTRA && s.qty[i] === 1} onClick={() => send({ type: 'qty', i, by: -1 })}><Minus aria-hidden="true" /></button>
                      <b aria-live="polite">{s.qty[i]}</b>
                      <button type="button" aria-label={`Agregar uno de ${p.name}`} onClick={() => send({ type: 'qty', i, by: 1 })}><Plus aria-hidden="true" /></button>
                    </span>
                    <b className={h.lineSum}>{money(p.price * s.qty[i])}</b>
                  </div>
                ))}
                {s.qty[EXTRA] === 0 && (
                  <button type="button" className={`${h.addLine} ${h.in}`} onClick={() => send({ type: 'qty', i: EXTRA, by: 1 })}>
                    <b><Plus aria-hidden="true" />{PRODUCTS[EXTRA].name}</b>
                    <small>Ya se lo cotizaste a {money(PRODUCTS[EXTRA].price)}</small>
                  </button>
                )}
                <div className={h.foot}>
                  <span>Total con IVA<b className={h.total}>{money(total)}</b></span>
                  <button type="button" className={`${h.btn} ${h.btnRed} ${h.hint}`} onClick={() => send({ type: 'go', step: 3 })}>Enviar por WhatsApp</button>
                </div>
              </div>
            )}

            {s.step === 3 && (
              <div className={`${h.pane} ${h.in}`}>
                <div className={h.chat}>
                  <div className={h.msgIn}><b>{s.client}</b>Buen día, ¿me pasas el precio por aquí?</div>
                  <div className={h.msgOut}>
                    <span className={h.file}><em aria-hidden="true">PDF</em><span><b>Cotización {s.folio}</b>{money(total)}</span></span>
                    <p>Hola, aquí está tu cotización. Cualquier duda, aquí estamos.</p>
                    <small>Leído 11:38</small>
                  </div>
                  {s.replied
                    ? <div className={`${h.msgIn} ${h.in}`}><b>{s.client}</b>Va, me quedo con todo. ¿Me lo mandan hoy?</div>
                    : <div className={h.typing} role="status" aria-label={`${s.client} está escribiendo`}><i /><i /><i /></div>}
                </div>
                <div className={h.foot}>
                  <span>Cotización {s.folio} · <b>{s.sold ? 'Aceptada' : 'Enviada'}</b></span>
                  <button type="button" className={`${h.btn} ${h.btnRed} ${s.replied ? h.hint : ''}`} disabled={!s.replied} onClick={() => send({ type: 'go', step: 4, mine: true })}>
                    {s.sold ? 'Ver tu equipo' : 'Marcar como aceptada'}
                  </button>
                </div>
              </div>
            )}

            {s.step === 4 && (
              <div className={`${h.pane} ${h.in}`}>
                {([['Valeria', s.calls, s.sales, true], ['Luis', 10, 1, false], ['Karen', 16, 0, false]] as const).map(([name, calls, sales, me]) => (
                  <div key={name} className={me ? h.sellerOn : undefined}>
                    <div className={h.seller}>
                      <span><b>{name}</b><small>{calls} llamadas · {sales} {sales === 1 ? 'venta' : 'ventas'}</small></span>
                      <b>{pct(calls, sales)} %</b>
                    </div>
                    <span className={`${h.track} ${h.trackBig}`} aria-hidden="true"><i style={{ width: `${pct(calls, sales)}%` }} /></span>
                  </div>
                ))}
                <div className={h.deals}>
                  <div className={h.won}>
                    <span><b>{s.client}</b><small>Aceptada hace un momento · Valeria</small></span>
                    <b className={h.wonSum}>{money(total)}</b>
                  </div>
                  <div className={h.open}>
                    <span><b>Constructora Ávila</b><small>Enviada hoy · Luis</small></span>
                    <b>$24,300</b>
                  </div>
                </div>
                <div className={h.ending}>
                  <p>Así se ve un día con Matices. Ahora, con tus clientes.</p>
                  <div className={h.chips}>
                    <Link href="/registro" className={`${h.btn} ${h.btnRed}`} {...trackAttrs(EVENTS.signupClick, { donde: 'un-dia' })}>Crear cuenta gratis</Link>
                    <button type="button" className={`${h.btn} ${h.btnDim}`} onClick={() => send({ type: 'restart' })}>Repetir el día</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
