'use client'

import { Suspense, useEffect } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Mail } from 'lucide-react'
import { LoadFailed } from '@/components/LoadFailed'
import { useMailOnly } from '@/lib/appFrame'
import { useSession } from '@/lib/profile'
import { screenAccess, viewerOf } from '@/lib/screenAccess'
import { LockedPanel } from '@/components/LockedPanel'
import { useMailAccount } from '@/lib/mail/client'
import { showMailNotice } from '@/lib/mail/composeStore'
import { useMailWindowOpen } from '@/lib/mail/mailWindow'
import type { MailAccess } from '@/lib/mailAccess'
import type { MailAccountInfo } from '@/lib/mail/types'
import { ConnectMail } from './ConnectMail'
import { GmailView } from './GmailView'
import { MailSettings } from './MailSettings'
import { OutlookView } from './OutlookView'
import { MailElsewhere } from './OwnWindow'
import { CorreoPageSkeleton } from './Skeletons'
import { useMailbox } from './useMailbox'
import s from './correo.module.css'

export default function CorreoPage() {
  // La carpeta, la búsqueda y la conversación abierta viven en la dirección
  return <Suspense fallback={<CorreoPageSkeleton />}><Correo /></Suspense>
}

/**
 * Correo (plan Cubeta): el Gmail o el Outlook de cada persona dentro de
 * Matices. Sin cuenta, la pantalla para conectarla; con cuenta, la vista
 * como Gmail o como Outlook según cuál conectó. Si está abierto en su propia
 * ventana (lib/mail/mailWindow.ts), aquí solo se avisa.
 */
function Correo() {
  const session = useSession()
  const q = useMailAccount()
  const sp = useSearchParams()
  const router = useRouter()
  const connected = sp.get('conectado') === '1'
  const alone = useMailOnly(usePathname())
  const elsewhere = useMailWindowOpen() && !alone

  // Volvió de conectar: se recarga la cuenta y se limpia la dirección
  useEffect(() => {
    if (!connected) return
    void q.reload().then(() => {
      showMailNotice('Tu correo quedó conectado.')
      router.replace('/correo', { scroll: false })
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected])

  const verdict = session ? screenAccess('correo', viewerOf(session)).verdict : 'open'
  if (verdict === 'locked') return <div className={s.lockedPage}><LockedPanel feature="correo" /></div>
  if (verdict !== 'open') {
    return (
      <div className={s.connect}>
        <div className={s.connectCard}>
          <span className={s.connectIcon}><Mail size={30} aria-hidden="true" /></span>
          <h1 className={s.connectTitle}>Correo todavía no está disponible</h1>
          <p className={s.connectLead}>Pronto podrás leer y responder tu Gmail u Outlook desde Matices.</p>
        </div>
      </div>
    )
  }
  if (q.error && !q.data) return <div className={s.page}><LoadFailed message={(q.error as Error).message} onRetry={() => void q.reload()} /></div>
  if (!q.data || connected) return <CorreoPageSkeleton />
  if (!q.data.account) return <ConnectMail access={q.data.access} />
  if (elsewhere) return <MailElsewhere />
  return <Inbox key={q.data.account.email} account={q.data.account} access={q.data.access} />
}

function Inbox({ account, access }: { account: MailAccountInfo; access: MailAccess }) {
  const box = useMailbox(account)
  const settings = box.settingsTab ? <MailSettings box={box} access={access} /> : null
  return account.provider === 'google' ? <GmailView box={box} settings={settings} /> : <OutlookView box={box} settings={settings} />
}
