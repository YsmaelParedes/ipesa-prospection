'use client'

/**
 * Correo sin cuenta conectada: elegir Gmail u Outlook. Cada persona conecta
 * la suya; nadie más la ve. Gmail solo aparece habilitado en las tiendas que
 * ya pueden usarlo (lib/mailAccess.ts).
 */
import { useSearchParams } from 'next/navigation'
import { Check, Mail } from 'lucide-react'
import { SiGmail } from '@icons-pack/react-simple-icons'
import type { MailAccess } from '@/lib/mailAccess'
import s from './correo.module.css'

const ERRORS: Record<string, string> = {
  cancelado: 'Cancelaste la conexión. Cuando quieras, inténtalo otra vez.',
  permiso: 'Faltó dar permiso para leer y enviar tu correo. Inténtalo otra vez y deja marcadas todas las casillas.',
  vencido: 'La conexión tardó demasiado. Inténtalo otra vez.',
  proveedor: 'Gmail u Outlook no respondieron. Inténtalo otra vez en unos minutos.',
  no_disponible: 'Correo todavía no está disponible para tu tienda.',
}

const POINTS = [
  'Lees, respondes y organizas tu correo sin salir de Matices.',
  'Ves al momento si quien te escribe está en tus Contactos, y le haces una cotización o un recordatorio.',
  'Tu cuenta es solo tuya: nadie más del equipo la ve. Nadie de Matices lee tus correos, no se usan para entrenar inteligencia artificial ni para publicidad, y no se venden.',
]

export function ConnectMail({ access }: { access: MailAccess }) {
  const sp = useSearchParams()
  const error = sp.get('error')
  return (
    <div className={s.connect}>
      <div className={s.connectCard}>
        <span className={s.connectIcon}><Mail size={30} aria-hidden="true" /></span>
        <h1 className={s.connectTitle}>Conecta tu correo</h1>
        <p className={s.connectLead}>Trae tu Gmail u Outlook a Matices y atiende a tus clientes desde un solo lugar.</p>
        {error && <div className={`${s.alert} ${s.alertError}`} role="alert">{ERRORS[error] ?? ERRORS.proveedor}</div>}
        <div className={s.providers}>
          {access.google ? (
            <a className={s.provider} href="/api/email/connect?provider=google">
              <span className={s.providerLogo}><SiGmail size={24} color="default" title="" aria-hidden /></span>
              <span className={s.providerName}>Gmail</span>
              <span className={s.providerDesc}>Cuentas de Gmail y de Google Workspace.</span>
            </a>
          ) : (
            <div className={`${s.provider} ${s.providerOff}`} aria-disabled="true">
              <span className={s.providerLogo}><SiGmail size={24} color="default" title="" aria-hidden /></span>
              <span className={s.providerName}>Gmail</span>
              <span className={s.providerDesc}>Muy pronto.</span>
            </div>
          )}
          <a className={s.provider} href="/api/email/connect?provider=microsoft">
            <span className={s.providerLogo} style={{ background: 'var(--c-blue-soft)', color: 'var(--c-blue-ink)' }}><Mail size={22} aria-hidden="true" /></span>
            <span className={s.providerName}>Outlook</span>
            <span className={s.providerDesc}>Outlook.com, Hotmail y Microsoft 365 de empresa.</span>
          </a>
        </div>
        {access.google && (
          <div className={s.note}>
            Si al conectar Gmail aparece «Google no verificó esta app», elige <b>Configuración avanzada</b> y luego <b>Ir a Matices</b>. Es normal mientras Google termina de revisar el permiso de Gmail.
          </div>
        )}
        <div className={s.note}>
          Si tu Outlook es de empresa, es posible que Microsoft pida que el administrador de tu empresa lo apruebe antes.
          {!access.google && ' Si usas Gmail, por ahora tus cotizaciones por correo salen de Matices y las respuestas te llegan a ti.'}
        </div>
        <ul className={s.points}>
          {POINTS.map(p => <li key={p}><Check size={17} aria-hidden="true" /><span>{p}</span></li>)}
        </ul>
      </div>
    </div>
  )
}
