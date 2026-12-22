'use client'

import { useEffect, type MouseEvent, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Sparkles } from 'lucide-react'
import { CopyGuard } from '@/components/CopyGuard'
import { ComposeDock } from '@/components/mail/ComposeDock'
import QueryBoundary from '@/components/QueryBoundary'
import { QuickCreateHost } from '@/components/QuickCreate'
import { useThemePref } from '@/components/ThemeMenu'
import { APP_NAME } from '@/lib/brand'
import { useMailAccount } from '@/lib/mail/client'
import { goInMatices, joinAsMailWindow } from '@/lib/mail/mailWindow'
import type { MailCounts } from '@/lib/mail/types'
import { useSession } from '@/lib/profile'
import { useAppUpdate } from '@/lib/useAppUpdate'
import { useCachedQuery } from '@/lib/useCachedQuery'

/**
 * La ventana de Correo (lib/mail/mailWindow.ts): solo el correo, sin menú,
 * barra de arriba ni avisos. Los enlaces a otras secciones (la ficha del
 * cliente, una cotización) se abren en la ventana de Matices.
 */
export function MailWindowFrame({ children }: { children: ReactNode }) {
  const router = useRouter()
  const session = useSession()
  const search = useSearchParams()
  const update = useAppUpdate()
  // Aquí no está el botón de Apariencia: la ventana sigue lo que se elija en Matices
  useThemePref()
  const account = useMailAccount().data?.account
  const unread = useCachedQuery<MailCounts>(account ? '/api/email/counts' : null).data?.inbox ?? 0

  useEffect(() => joinAsMailWindow(s => router.push(`/correo${s}`, { scroll: false })), [router])

  // El título de la ventana, para encontrarla entre las demás
  useEffect(() => { document.title = `Correo${unread ? ` (${unread > 99 ? '99+' : unread})` : ''} · ${APP_NAME}` }, [unread, search])

  const elsewhere = (e: MouseEvent) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]')
    if (!a || a.target === '_blank' || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    const url = new URL(a.href)
    if (url.origin !== window.location.origin || url.pathname === '/correo' || url.pathname.startsWith('/api/')) return
    // Link no navega si ya se atendió el clic
    e.preventDefault()
    goInMatices(url.pathname + url.search)
  }

  return (
    <div className="app app--fill" onClickCapture={elsewhere}>
      <div className="brand-line" aria-hidden="true" />
      <main className="main main--fill">
        {update.latest && (
          <div className="plan-banner push" role="status">
            <Sparkles style={{ width: 16, height: 16, flexShrink: 0 }} />
            <span><strong>Hay una versión nueva de {APP_NAME} (v{update.latest}).</strong></span>
            <button className="plan-banner-cta" onClick={update.reload}>Actualizar</button>
          </div>
        )}
        <div className="content"><QueryBoundary>{children}</QueryBoundary></div>
      </main>
      <QuickCreateHost />
      <ComposeDock />
      <CopyGuard
        active={!!session?.store && !session.isAdmin}
        label={[session?.user.name || session?.user.email, session?.store?.name].filter(Boolean).join(' · ')}
      />
    </div>
  )
}
