'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import type { MenuPageId } from '@/lib/menu'
import { AppFrame } from './AppFrame'
import { CallDemo } from './CallDemo'
import { CampaignDemo } from './CampaignDemo'
import { ChatDemo } from './ChatDemo'
import { ContactsDemo } from './ContactsDemo'
import { MailDemo } from './MailDemo'
import { QuoteDemo } from './QuoteDemo'
import { TeamDemo } from './TeamDemo'
import { demoUsed } from './shared'
import { MAIL_STATUS } from '../correo/availability'
import s from './demos.module.css'
import { ChartColumn, FileText, Mail, Megaphone, MessageCircle, Phone, Users } from 'lucide-react'

/** Las demos del sitio. En «Para tu tienda» van en pestañas; cada página de producto muestra la suya. */
export type DemoKey = 'call' | 'quote' | 'contacts' | 'team' | 'campaign' | 'mail' | 'chat'

const DEMOS: Record<DemoKey, {
  tab: string; icon: React.ReactNode; title: string; text: string; steps: string[]; tryIt: string; href: string; more: string
  Demo: () => React.ReactElement
  /** En qué pantalla de la app va (se marca en el menú) y su título. `names`: cabe el menú completo. */
  at: MenuPageId; screen: string; names?: boolean
  /** A todo lo ancho: la explicación va abajo, en un renglón (la hoja de la cotización y la bandeja necesitan espacio). */
  wide?: boolean
}> = {
  call: {
    tab: 'Registrar una llamada', icon: <Phone aria-hidden="true" />,
    title: 'Registrar una llamada', text: 'Así trabaja un vendedor en la pantalla Hoy del Sistema Comercial.',
    steps: ['Toca a un cliente de tu lista.', 'Elige cómo te fue.', 'Acepta la fecha que te sugerimos y guarda.'],
    tryIt: 'Pruébalo: registra una «Cotización» y mira cómo avanza tu meta.', href: '/inicio/sistema-comercial', more: 'Conoce el Sistema Comercial',
    Demo: CallDemo, at: 'hoy', screen: 'Hoy',
  },
  quote: {
    tab: 'Cotizaciones', icon: <FileText aria-hidden="true" />,
    title: 'Cotizaciones', text: 'Arma la cotización y mírala al momento, tal como la recibirá tu cliente.',
    steps: ['Cambia una cantidad o un precio.', 'Agrega un producto con tu último precio.', 'Envíala por WhatsApp.'],
    tryIt: 'Pruébalo: agrega un producto y mira cómo cambia el total.', href: '/inicio/cotizaciones', more: 'Conoce Cotizaciones',
    Demo: QuoteDemo, at: 'cotizaciones', screen: 'Nueva cotización', wide: true,
  },
  contacts: {
    tab: 'Contactos', icon: <Users aria-hidden="true" />,
    title: 'Contactos', text: 'De un vistazo: a quién puedes escribirle o llamarle, en qué va cada uno y qué sigue.',
    steps: ['Elige una vista: con WhatsApp, en cotización, clientes…', 'Ordena por «Siguiente paso»: lo vencido sale primero.', 'Llama, escribe o toca el nombre para ver su ficha.'],
    tryIt: 'Pruébalo: escribe «jose», sin acento, y encuentra a José.', href: '/inicio/contactos', more: 'Conoce Contactos',
    Demo: ContactsDemo, at: 'contactos', screen: 'Contactos',
  },
  team: {
    tab: 'Equipo y metas', icon: <ChartColumn aria-hidden="true" />,
    title: 'Equipo y metas', text: 'El administrador ve a cada vendedor contra su meta del día.',
    steps: ['Registra una venta de un vendedor.', 'Cambia la meta diaria.', 'Mira cómo se mueven las barras.'],
    tryIt: 'Pruébalo: baja la meta a 20 y ve quién la cumple.', href: '/inicio/equipo-y-permisos', more: 'Conoce Equipo y permisos',
    Demo: TeamDemo, at: 'reportes', screen: 'Equipo hoy',
  },
  campaign: {
    tab: 'Campañas', icon: <Megaphone aria-hidden="true" />,
    title: 'Campañas', text: 'Manda una promoción por WhatsApp a tus grupos de clientes, con el nombre de cada uno.',
    steps: ['Elige uno o varios grupos.', 'Escoge la plantilla y mira cómo llega.', 'Revisa los datos y envía.'],
    tryIt: 'Pruébalo: elige «Todos tus clientes» y mira qué pasa con el límite del día.', href: '/inicio/campanas', more: 'Conoce Campañas',
    Demo: CampaignDemo, at: 'campanas', screen: 'Nueva campaña',
  },
  mail: {
    tab: 'Correo', icon: <Mail aria-hidden="true" />,
    title: 'Correo', text: `Tu bandeja dentro de Matices, con la forma de Gmail o de Outlook. ${MAIL_STATUS}.`,
    steps: ['Abre el correo de un cliente.', 'Respóndele, cotízale o ponte un recordatorio.', 'Cambia de Gmail a Outlook.'],
    tryIt: 'Pruébalo: responde el correo de Constructora Ávila y cambia a Outlook.', href: '/inicio/correo', more: 'Conoce Correo',
    Demo: MailDemo, at: 'correo', screen: 'Correo', wide: true, names: true,
  },
  chat: {
    tab: 'WhatsApp', icon: <MessageCircle aria-hidden="true" />,
    title: 'WhatsApp', text: 'Los chats de tu tienda, con cada cliente a la vista mientras contestas.',
    steps: ['Abre un chat.', 'Contesta o usa una respuesta rápida.', 'Manda la cotización ahí mismo.'],
    tryIt: 'Pruébalo: contéstale a Karen y mándale su cotización.', href: '/inicio/whatsapp', more: 'Conoce WhatsApp',
    Demo: ChatDemo, at: 'conversaciones', screen: 'WhatsApp', wide: true, names: true,
  },
}
const ORDER: DemoKey[] = ['call', 'quote', 'chat', 'contacts', 'team', 'campaign', 'mail']

function Side({ k, link }: { k: DemoKey; link: boolean }) {
  const d = DEMOS[k]
  return (
    <aside className={s.side}>
      <h3>{d.title}</h3>
      <p>{d.text}</p>
      <ol>{d.steps.map(x => <li key={x}>{x}</li>)}</ol>
      <div className={s.try}>{d.tryIt}</div>
      {link && <Link href={d.href} className={s.sideLink}>{d.more} →</Link>}
    </aside>
  )
}

/** La explicación de una demo ancha: una línea abajo, con su enlace. */
function WideNote({ k, link }: { k: DemoKey; link: boolean }) {
  const d = DEMOS[k]
  return (
    <div className={s.wideNote}>
      <p>{link && <><strong>{d.title}.</strong> {d.text} </>}{d.tryIt}</p>
      {link && <Link href={d.href} className={s.sideLink}>{d.more} →</Link>}
    </div>
  )
}

/** Las demos en pestañas (flechas para cambiar de pestaña). `bare`: sin la explicación de al lado. */
export function DemoTabs({ bare = false }: { bare?: boolean }) {
  const [active, setActive] = useState<DemoKey>('call')
  const refs = useRef<Partial<Record<DemoKey, HTMLButtonElement | null>>>({})
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const i = ORDER.indexOf(active)
    const next = ORDER[(i + (e.key === 'ArrowRight' ? 1 : ORDER.length - 1)) % ORDER.length]
    setActive(next)
    refs.current[next]?.focus()
  }
  const { Demo, wide, at, screen, names } = DEMOS[active]
  return (
    <div>
      <div className={s.tabs} role="tablist" aria-label="Demos de Matices" onKeyDown={onKey}>
        {ORDER.map(k => (
          <button
            key={k} ref={el => { refs.current[k] = el }} type="button" role="tab" id={`demo-tab-${k}`}
            aria-selected={active === k} aria-controls="demo-panel" tabIndex={active === k ? 0 : -1}
            className={`${s.tab} ${s.press}`} onClick={() => setActive(k)} data-demo-tab={k}
          >
            {DEMOS[k].icon}{DEMOS[k].tab}
          </button>
        ))}
      </div>
      <div className={`${s.layout} ${bare ? s.single : ''} ${wide ? s.layoutWide : ''}`}>
        <div
          className={s.stage} role="tabpanel" id="demo-panel" aria-labelledby={`demo-tab-${active}`}
          onPointerDownCapture={() => demoUsed(active)} onKeyDownCapture={() => demoUsed(active)}
        >
          <AppFrame at={at} title={screen} names={names}><Demo key={active} /></AppFrame>
        </div>
        {!bare && (wide ? <WideNote k={active} link /> : <Side k={active} link />)}
      </div>
    </div>
  )
}

/** Una sola demo con su explicación (páginas de producto). */
export function SingleDemo({ k }: { k: DemoKey }) {
  const { Demo, wide, at, screen, names } = DEMOS[k]
  return (
    <div className={`${s.layout} ${wide ? s.layoutWide : ''}`}>
      <div className={s.stage} onPointerDownCapture={() => demoUsed(k)} onKeyDownCapture={() => demoUsed(k)}><AppFrame at={at} title={screen} names={names}><Demo /></AppFrame></div>
      {wide ? <WideNote k={k} link={false} /> : <Side k={k} link={false} />}
    </div>
  )
}
