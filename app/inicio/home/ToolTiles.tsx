'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { demoUsed, norm } from '../demos/shared'
import h from './home.module.css'

/** Las cuatro herramientas que no salen en «Un día en tu tienda», cada una con su pieza para probar. */

function Tile({ id, tone, title, text, href, children }: { id: string; tone: string; title: string; text: string; href: string; children: React.ReactNode }) {
  return (
    <article id={id} className={h.tile}>
      <div className={`${h.tileStage} ${tone}`}><div className={h.tileApp}>{children}</div></div>
      <Link href={href} className={h.tileLink}>
        <h3>{title}</h3>
        <p>{text}</p>
        <ArrowRight aria-hidden="true" />
      </Link>
    </article>
  )
}

const PEOPLE = [
  ['José Pérez', 'Pintor · Puebla'], ['María José López', 'Hogar · Puebla'], ['Ferretería Arce', 'Ferretería · Atlixco'],
  ['Hotel Sol', 'Empresa · Puebla'], ['Constructora Ávila', 'Constructora · Atlixco'], ['José Ramírez', 'Pintor · San Andrés'],
]
function Search() {
  const [q, setQ] = useState('')
  const found = PEOPLE.filter(p => norm(p.join(' ')).includes(norm(q.trim())))
  return (
    <>
      <label className={h.search}>
        Busca «jose», sin acento
        <input type="search" value={q} placeholder="Nombre, tipo o zona" autoComplete="off" onChange={e => { setQ(e.target.value); demoUsed('contacts') }} />
      </label>
      <ul className={h.found} aria-live="polite">
        {found.slice(0, 4).map(([name, sub]) => <li key={name}><b>{name}</b><span>{sub}</span></li>)}
        {!found.length && <li><span>Nadie con ese nombre en el ejemplo.</span></li>}
      </ul>
    </>
  )
}

const GROUPS: [string, number][] = [['Pintores', 84], ['Constructoras', 37], ['Ferreterías', 22], ['Hogar', 126]]
function Campaign() {
  const [on, setOn] = useState([0])
  const people = on.reduce((t, i) => t + GROUPS[i][1], 0)
  const toggle = (i: number) => { setOn(v => (v.includes(i) ? v.filter(x => x !== i) : [...v, i])); demoUsed('campaign') }
  return (
    <>
      <span className={h.tileAsk}>¿A quién le mandas la promoción?</span>
      <div className={h.chips}>
        {GROUPS.map(([name], i) => <button key={name} type="button" className={h.chip} aria-pressed={on.includes(i)} onClick={() => toggle(i)}>{name}</button>)}
      </div>
      <p className={h.reach} aria-live="polite"><b>{people}</b> {people === 0 ? 'Elige al menos un grupo' : 'la reciben con su nombre'}</p>
    </>
  )
}

const TODOS = [['Llamar a Karen López', '10:00'], ['Enviar precio a Constructora Ríos', '12:30'], ['Visita a Hotel Las Palmas', '16:00']]
function Agenda() {
  const [done, setDone] = useState([0])
  const toggle = (i: number) => { setDone(v => (v.includes(i) ? v.filter(x => x !== i) : [...v, i])); demoUsed('agenda') }
  return (
    <>
      <span className={h.tileAsk} aria-live="polite">{done.length === TODOS.length ? 'Listo por hoy' : `Para hoy: ${done.length} de ${TODOS.length} hechos`}</span>
      <div className={h.todos}>
        {TODOS.map(([name, time], i) => (
          <button key={name} type="button" aria-pressed={done.includes(i)} onClick={() => toggle(i)}>
            <span className={h.todoCheck} aria-hidden="true"><Check /></span><b>{name}</b><small>{time}</small>
          </button>
        ))}
      </div>
    </>
  )
}

const MAIL_DONE = { quote: 'Cotización nueva para Constructora Ávila.', remind: 'Te avisamos mañana a las 10:00.' }
function MailTile() {
  const [did, setDid] = useState<keyof typeof MAIL_DONE | null>(null)
  const act = (k: keyof typeof MAIL_DONE) => { setDid(k); demoUsed('mail') }
  return (
    <>
      <span className={h.known}>Ya está en tus Contactos</span>
      <p className={h.mail}><b>Constructora Ávila</b>Necesitamos 12 cubetas de vinílica blanca y 4 de sellador para la torre B.</p>
      <p className={h.mailDid} role="status">{did && <><Check aria-hidden="true" />{MAIL_DONE[did]}</>}</p>
      <div className={h.chips}>
        <button type="button" className={`${h.btn} ${h.btnRed}`} onClick={() => act('quote')}>Cotizar</button>
        <button type="button" className={`${h.btn} ${h.btnLine}`} onClick={() => act('remind')}>Recordarme</button>
      </div>
    </>
  )
}

/** `mailText`: lo que se puede prometer de Correo (correo/availability.ts). */
export function ToolTiles({ mailText }: { mailText: string }) {
  return (
    <div className={h.tiles}>
      <Tile id="contactos" tone={h.tileCyan} title="Contactos" text="Tu base por zonas, importada desde tu Excel." href="/inicio/contactos"><Search /></Tile>
      <Tile id="whatsapp" tone={h.tileMagenta} title="Campañas de WhatsApp" text="Sabes quién la leyó y quién respondió." href="/inicio/campanas"><Campaign /></Tile>
      <Tile id="agenda" tone={h.tileLime} title="Agenda y avisos" text="Te avisa a la hora, aunque la app esté cerrada." href="/inicio/ayuda/agenda-y-avisos"><Agenda /></Tile>
      <Tile id="correo" tone={h.tileBlue} title="Correo" text={mailText} href="/inicio/correo"><MailTile /></Tile>
    </div>
  )
}
