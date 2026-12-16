'use client'

import { BarChart3, CheckCheck, Download, FileText, Lock, Mail, MessageCircle, PenLine, Send, ShieldCheck, Target, Users, type LucideIcon } from 'lucide-react'
import { useLockSeen, useUpgradeDialog } from '@/components/UpgradeDialog'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { fmtMoney, type PriceResponse } from '@/lib/billing'
import { GMAIL_SOON_NOTE } from '@/lib/mailAccess'
import { ANNUAL_FREE_MONTHS, PAID_PLAN } from '@/lib/planCatalog'
import s from './Upgrade.module.css'

type Panel = {
  title: string
  benefits: { icon: LucideIcon; tone: [string, string]; title: string; text: string }[]
  /** Vista de ejemplo: una tabla con datos inventados. `text`: las columnas son texto, no cifras. */
  caption: string; head: string[]; rows: string[][]; deltas?: string[]; text?: boolean
  previewNote: string
  foot: string
}

const PANELS: Record<'campanas' | 'plantillas' | 'correo' | 'reportes', Panel> = {
  campanas: {
    title: 'Manda tus promociones por WhatsApp',
    benefits: [
      { icon: Users, tone: ['var(--c-cyan-soft)', 'var(--c-cyan-ink)'], title: 'Eliges a quién le llega', text: 'Por zona, segmento, etapa, vendedor o canal, con los contactos que ya tienes aquí.' },
      { icon: Send, tone: ['var(--c-magenta-soft)', 'var(--c-magenta-ink)'], title: 'Lista en 3 pasos', text: 'A quién, qué mensaje y revisar. Puede llevar foto y el nombre de cada cliente.' },
      { icon: CheckCheck, tone: ['var(--c-lime-soft)', 'var(--c-lime-ink)'], title: 'Ves quién la leyó y quién respondió', text: 'Y contestas desde el mismo chat, con el historial del cliente a la vista.' },
    ],
    caption: 'Campañas',
    head: ['Campaña', 'Enviadas', 'Leídas', 'Respondieron'],
    rows: [
      ['Oferta de vinílica', '180', '142', '31'],
      ['Temporada de lluvias', '96', '71', '14'],
      ['Precios del mes', '64', '52', '9'],
    ],
    previewNote: 'Datos inventados para mostrar cómo se ve. En tu tienda salen de las campañas que mandes.',
    foot: 'Las campañas salen del número de WhatsApp de tu tienda. Meta cobra aparte los mensajes de campaña, según sus tarifas.',
  },
  plantillas: {
    title: 'Ten tus mensajes listos y aprobados',
    benefits: [
      { icon: PenLine, tone: ['var(--c-cyan-soft)', 'var(--c-cyan-ink)'], title: 'Empiezas con un ejemplo', text: 'Ofertas, producto nuevo, pedido listo y más, ya escritos para tiendas de pintura. Cambias lo que quieras.' },
      { icon: ShieldCheck, tone: ['var(--c-lime-soft)', 'var(--c-lime-ink)'], title: 'La mandas a revisión desde aquí', text: 'Y ves si WhatsApp ya la aprobó, sin salir de Matices.' },
      { icon: MessageCircle, tone: ['var(--c-magenta-soft)', 'var(--c-magenta-ink)'], title: 'La usas en campañas y en chats', text: 'Para mandar una promoción o escribirle tú primero a un cliente.' },
    ],
    caption: 'Plantillas', text: true,
    head: ['Plantilla', 'Tipo', 'Estado'],
    rows: [
      ['Oferta de vinílica', 'Marketing', 'Aprobada'],
      ['Pedido listo', 'Utilidad', 'Aprobada'],
      ['Producto nuevo', 'Marketing', 'En revisión'],
    ],
    previewNote: 'Ejemplos inventados para mostrar cómo se ve.',
    foot: 'Las plantillas las revisa y aprueba WhatsApp. Se usan con el número de tu tienda conectado.',
  },
  correo: {
    title: 'Tu Gmail u Outlook dentro de Matices',
    benefits: [
      { icon: Mail, tone: ['var(--c-cyan-soft)', 'var(--c-cyan-ink)'], title: 'Todo en un solo lugar', text: 'Lees, respondes y organizas tu correo sin cambiar de ventana.' },
      { icon: Users, tone: ['var(--c-magenta-soft)', 'var(--c-magenta-ink)'], title: 'Sabes quién te escribe', text: 'Si la persona está en tus Contactos, ves sus datos junto al mensaje.' },
      { icon: FileText, tone: ['var(--c-lime-soft)', 'var(--c-lime-ink)'], title: 'Cotizas desde el correo', text: 'Le haces una cotización o un recordatorio sin salir de la conversación.' },
    ],
    caption: 'Recibidos', text: true,
    head: ['De', 'Asunto', 'Hora'],
    rows: [
      ['Ana López', 'Cotización para 12 cubetas', '10:24'],
      ['Juan Pérez', 'Re: Precio del impermeabilizante', '9:58'],
      ['Carlos Ruiz', '¿Tienen este color?', 'Ayer'],
    ],
    previewNote: 'Correos inventados para mostrar cómo se ve. Cada persona conecta su cuenta y nadie más la ve.',
    foot: `En Litro sigues mandando tus cotizaciones por correo. Cubeta agrega tu bandeja completa. ${GMAIL_SOON_NOTE}`.trim(),
  },
  reportes: {
    title: 'Mide a tu equipo con gráficas',
    benefits: [
      { icon: Target, tone: ['var(--c-cyan-soft)', 'var(--c-cyan-ink)'], title: 'Cada vendedor contra su meta', text: 'Llamadas, cotizaciones y ventas de hoy contra lo que cada quien se propuso.' },
      { icon: BarChart3, tone: ['var(--c-magenta-soft)', 'var(--c-magenta-ink)'], title: 'Contra el periodo anterior', text: 'El día, la semana, el mes o el año, con lo vendido día por día y por zona y segmento.' },
      { icon: Download, tone: ['var(--c-lime-soft)', 'var(--c-lime-ink)'], title: 'Filtros y Excel', text: 'Por vendedor, zona o segmento, y lo descargas para revisarlo o compartirlo.' },
    ],
    head: ['Vendedor', 'Llamadas', 'Cotizado', 'Vendido'],
    rows: [
      ['Luis Herrera', '64', '$48,200', '$21,950'],
      ['Mariana Cruz', '52', '$36,750', '$17,300'],
      ['Pedro Sánchez', '41', '$22,400', '$9,860'],
    ],
    deltas: ['+18 %', '+6 %', '−4 %'],
    caption: 'Este mes',
    previewNote: 'Datos inventados para mostrar cómo se ve. En tu tienda salen de las llamadas y cotizaciones de tu equipo.',
    foot: 'Tus oportunidades siguen en el Sistema Comercial. Reportes compara a los vendedores de un equipo; por eso es de Cubeta.',
  },
}

/**
 * Sección con candado en Litro (Reportes, Campañas, Plantillas y Correo): qué
 * hace, una vista de ejemplo con datos inventados y el botón que abre el aviso
 * «Cambiar a Cubeta». WhatsApp tiene la suya (WhatsAppOffer).
 */
export function LockedPanel({ feature }: { feature: keyof typeof PANELS }) {
  const p = PANELS[feature]
  const upgrade = useUpgradeDialog()
  const { data } = useCachedQuery<PriceResponse>('/api/billing/prices')
  const monthly = data?.monthly?.[PAID_PLAN]
  const annual = data?.annual?.[PAID_PLAN]
  useLockSeen(feature)

  return (
    <>
      <section className={s.locked}>
        <div>
          <span className={s.tag}><Lock size={13} strokeWidth={2.4} aria-hidden="true" />Incluido en el plan Cubeta</span>
          <h2 className={s.lockedTitle}>{p.title}</h2>
          <ul className={s.benefits}>
            {p.benefits.map(b => (
              <li key={b.title}>
                <span className={s.benefitIcon} style={{ background: b.tone[0], color: b.tone[1] }} aria-hidden="true"><b.icon size={16} /></span>
                <span><strong>{b.title}</strong><span>{b.text}</span></span>
              </li>
            ))}
          </ul>
          <div className={s.cta}>
            <button type="button" className="btn btn-primary" onClick={() => upgrade.open(feature)}>Cambiar a Cubeta</button>
            {monthly && (
              <span className={s.ctaNote}>
                {fmtMoney(monthly.amount, monthly.currency)} al mes{annual ? `, o ${fmtMoney(annual.amount, annual.currency)} al año con ${ANNUAL_FREE_MONTHS} meses gratis` : ''}
              </span>
            )}
          </div>
        </div>

        <div className={s.preview} aria-hidden="true">
          <div className={s.previewHead}>{p.caption}<small>Vista de ejemplo</small></div>
          <table className={`${s.previewTable} ${p.text ? s.previewText : ''}`}>
            <thead><tr>{p.head.map(h => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {p.rows.map((r, i) => (
                <tr key={r[0]}>
                  {r.map((c, j) => (
                    <td key={j}>
                      {c}
                      {j === r.length - 1 && p.deltas?.[i] && <> <small className={p.deltas[i].startsWith('−') ? s.down : s.up}>{p.deltas[i]}</small></>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className={s.previewNote}>{p.previewNote}</p>
        </div>
      </section>
      <p className={s.lockedFoot}>{p.foot}</p>
      {upgrade.dialog}
    </>
  )
}
