import { Mail, Paperclip, Reply, UserRound } from 'lucide-react'
import { SiGmail } from '@icons-pack/react-simple-icons'
import { SAMPLE_MAILS } from '../demos/mailSample'
import { Ic } from '../_ui'
import { GMAIL_SOON, MAIL_SOON } from './availability'
import s from '../inicio.module.css'

/* Vistas de ejemplo de Correo (sin interacción). */

const CLIENT = SAMPLE_MAILS[0]

/** El correo de un cliente abierto: la franja de Contactos y lo que se hace desde ahí. */
export function MailClientMock() {
  return (
    <div className={s.mock} aria-hidden="true">
      <div className={s.mailSubject}>{CLIENT.subject}</div>
      <div className={s.mailBanner}><UserRound />{CLIENT.from} está en tus Contactos<b>Abrir ficha</b></div>
      <div className={s.mailFrom}>
        <span className={`${s.av} ${s.avCyan}`}>CÁ</span>
        <span className={s.rowName}>{CLIENT.from}<small>Para: yo · {CLIENT.time}</small></span>
      </div>
      <p className={s.mailText}>{CLIENT.body[1]}</p>
      {CLIENT.file && <span className={s.mailFile}><Paperclip />{CLIENT.file.name}<small>{CLIENT.file.size}</small></span>}
      <div className={s.mailActions}>
        <span><Reply />Responder</span><span><Ic.quote />Cotizar</span><span><Ic.calendar />Agenda</span>
      </div>
    </div>
  )
}

/** Conectar la cuenta: Gmail u Outlook, y de quién es. */
export function MailConnectMock() {
  return (
    <div className={s.mock} aria-hidden="true">
      <div className={s.mockHead}><strong>Conecta tu correo</strong><small>Solo tú lo ves</small></div>
      {([
        ['Gmail', 'Gmail y Google Workspace', <SiGmail key="g" size={20} color="default" title="" />, GMAIL_SOON],
        ['Outlook', 'Outlook.com, Hotmail y Microsoft 365', <Mail key="o" />, MAIL_SOON],
      ] as const).map(([name, text, icon, soon]) => (
        <div key={name} className={s.mockRow}>
          <span className={`${s.mailLogo} ${name === 'Outlook' ? s.tBlue : ''}`}>{icon}</span>
          <span className={s.rowName}>{name}<small>{text}</small></span>
          <em className={s.mockTag}>{soon ? 'Muy pronto' : 'Conectar'}</em>
        </div>
      ))}
      <div className={s.mailLocks}>
        <span><Ic.lock />Entras en la ventana de Google o de Microsoft</span>
        <span><Ic.eyeOff />Nadie más de tu equipo ve tu bandeja</span>
      </div>
    </div>
  )
}
