import { Bubble, Chat } from '@/components/WhatsAppBubble'
import { rejectionText } from '@/lib/whatsappTemplates'
import { CAMPAIGN_TEMPLATES, SAMPLE_NAME, SAMPLE_PHOTO } from '../demos/campaignSample'
import { Ic } from '../_ui'
import s from '../inicio.module.css'

/* Pantallas de muestra de Campañas y Plantillas (solo para ver, sin interacción). */

const fmt = (n: number) => n.toLocaleString('es-MX')

const TEMPLATES: [string, string, 'ok' | 'review' | 'bad'][] = [
  ['Oferta por tiempo limitado', 'Promoción · con foto', 'ok'],
  ['Pedido listo', 'Aviso', 'review'],
  ['Precios del mes', 'Promoción', 'bad'],
]
const STATE = { ok: ['Aprobada', s.stOk], review: ['En revisión', s.stReview], bad: ['Rechazada', s.stBad] } as const

/** Plantillas: la lista con su estado y, encima, cómo le llega una al cliente. */
export function TemplatesMock() {
  return (
    <div className={s.panels} aria-hidden="true">
      <div className={s.panel}>
        <div className={s.panelHead}><strong>Plantillas</strong><small>3 plantillas</small></div>
        {TEMPLATES.map(([name, kind, state]) => (
          <div key={name} className={s.mockRow}>
            <span className={s.rowName}>{name}<small>{kind}</small></span>
            <em className={`${s.mockTag} ${STATE[state][1]}`}>{STATE[state][0]}</em>
          </div>
        ))}
        <p className={s.tplReason}><strong>Por qué la rechazó WhatsApp:</strong> {rejectionText('INVALID_FORMAT')}</p>
      </div>
      <div className={`${s.panel} ${s.panelTeam} ${s.campChat}`}>
        <Chat store="Tu tienda">
          <Bubble template={CAMPAIGN_TEMPLATES[0]} mode="sample" personalize name={SAMPLE_NAME} image={{ url: SAMPLE_PHOTO }} />
        </Chat>
      </div>
    </div>
  )
}

const REPLIES: [string, string, string, string][] = [
  ['JP', 'José Pérez', 'Pintores', '¿Hasta cuándo es la promoción?'],
  ['CA', 'Constructora Ávila', 'Constructoras', 'Quiero cotizar'],
  ['ML', 'María José López', 'Hogar', '¿Tienen el color arena en cubeta?'],
]
const AV = [s.avBrand, s.avAmber, s.avCyan]

/** Resultados de una campaña: los números y lo que contestó cada quien. */
export function ResultsMock() {
  const [sent, read, replied] = [215, 159, 27]
  return (
    <div className={s.mock} aria-hidden="true">
      <div className={s.mockHead}><strong>Oferta por tiempo limitado</strong><small>Hoy · 4 grupos</small></div>
      <div className={s.campStats}>
        <div><strong>{fmt(sent)}</strong><small>Enviadas</small></div>
        <div><strong>{fmt(read)}</strong><small>Leyeron</small></div>
        <div className={s.campReplied}><strong>{fmt(replied)}</strong><small>Respondieron</small></div>
      </div>
      <div className={s.campTabs}>
        <span className={s.campTabOn}>Respondieron {replied}</span>
        <span>Leyeron {read - replied}</span>
        <span>Sin leer {sent - read}</span>
        <span>No llegó 0</span>
      </div>
      {REPLIES.map(([ini, name, group, text], i) => (
        <div key={name} className={s.mockRow}>
          <span className={`${s.av} ${AV[i]}`}>{ini}</span>
          <span className={s.campWho}>{name}<small>{group}</small><span className={s.campSaid}>{text}</span></span>
        </div>
      ))}
    </div>
  )
}

/** El límite del día: lo que no cabe se queda para después, y quién no entra. */
export function QuotaMock() {
  return (
    <div className={s.mock} aria-hidden="true">
      <div className={s.mockHead}><strong>Hoy</strong><small>WhatsApp te deja escribir a 250 personas al día</small></div>
      <div className={s.campBar}><span>250 de 250</span><i><b style={{ width: '100%' }} /></i></div>
      <div className={s.campPending}>
        <div><strong>Faltan 64 personas por recibir «Oferta por tiempo limitado»</strong>Hoy llegaste al límite del día.</div>
        <span className={s.campBtn}>Enviar a los 64</span>
      </div>
      <div className={s.mockRow}>
        <span className={`${s.av} ${s.avPurple}`}>FA</span>
        <span className={s.rowName}>Ferretería Arce<small>Teléfono fijo</small></span>
        <em className={s.mockTag}><Ic.phone className={s.tagIcon} />No entra</em>
      </div>
      <div className={s.mockRow}>
        <span className={`${s.av} ${s.avCyan}`}>LR</span>
        <span className={s.rowName}>Luis Ramírez<small>Respondió BAJA</small></span>
        <em className={s.mockTag}>De baja</em>
      </div>
    </div>
  )
}
