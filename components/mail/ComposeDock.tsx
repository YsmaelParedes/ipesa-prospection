'use client'

import { useEffect } from 'react'
import { ChevronUp, Maximize2, Minimize2, Minus, PenLine, X } from 'lucide-react'
import { useMailAccount } from '@/lib/mail/client'
import {
  closeCompose, dismissNotice, focusCompose, hasUnsavedMail, setComposeAccount, setMaximized, toggleMinimized, undoSend,
  useComposeState, type ComposeWindow,
} from '@/lib/mail/composeStore'
import { ComposeForm } from './ComposeForm'
import s from './compose.module.css'

const titleOf = (w: ComposeWindow, provider: 'google' | 'microsoft') =>
  w.subject.trim() || (provider === 'google' ? 'Mensaje nuevo' : '(Sin asunto)')

/**
 * Las ventanas de redactar, montadas en el marco de la app (AppShell): siguen
 * abiertas o minimizadas aunque cambies de sección.
 *  · Como Gmail: ventanas flotantes abajo a la derecha, una junto a otra.
 *  · Como Outlook: pestañas abajo; la del frente se abre encima (o, en la
 *    pantalla de Correo, dentro del panel de lectura).
 * Abajo a la izquierda, el aviso de «Enviando… Deshacer».
 */
export function ComposeDock() {
  const { data } = useMailAccount()
  const account = data?.account ?? null
  const st = useComposeState()

  useEffect(() => { setComposeAccount(account) }, [account])

  // Avisar antes de cerrar la pestaña si hay algo por guardar o por enviar
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (hasUnsavedMail()) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  // Con una ventana al frente en el celular, la página de atrás no se mueve
  const fullscreen = st.windows.some(w => !w.minimized)
  useEffect(() => {
    document.body.dataset.compose = fullscreen ? '1' : ''
    return () => { document.body.dataset.compose = '' }
  }, [fullscreen])

  const notice = st.notice && (
    <div className={`${s.notice} ${st.notice.tone === 'error' ? s.noticeError : ''}`} role="status" aria-live="polite">
      <span>{st.notice.text}</span>
      {st.notice.undo && st.pending && <button type="button" className={s.noticeAction} onClick={undoSend}>Deshacer</button>}
      {st.notice.action && <button type="button" className={s.noticeAction} onClick={() => { const run = st.notice?.action?.run; dismissNotice(); run?.() }}>{st.notice.action.label}</button>}
      <button type="button" className={s.noticeClose} aria-label="Cerrar aviso" onClick={dismissNotice}><X size={15} /></button>
    </div>
  )

  if (!account) return notice || null
  const provider = account.provider
  const form = (w: ComposeWindow, popOut?: () => void) => (
    <ComposeForm win={w} provider={provider} me={account.email} signature={account.signature} onPopOut={popOut} />
  )

  if (provider === 'microsoft') {
    const active = st.windows.find(w => w.key === st.active && !w.minimized) ?? null
    // En la pantalla de Correo, la del frente se muestra en el panel de lectura
    const popup = active && (!st.inline || active.maximized) ? active : null
    return (
      <>
        {st.windows.length > 0 && (
          <div className={s.tabs} data-private role="tablist" aria-label="Correos que estás escribiendo">
            {st.windows.map(w => (
              <div key={w.key} className={`${s.tab} ${w.key === active?.key ? s.tabOn : ''}`}>
                <button type="button" role="tab" aria-selected={w.key === active?.key} className={s.tabMain}
                  onClick={() => w.key === active?.key ? toggleMinimized(w.key) : focusCompose(w.key)}>
                  <PenLine size={15} aria-hidden="true" />
                  <span>{titleOf(w, provider)}</span>
                </button>
                <button type="button" className={s.tabX} aria-label="Guardar y cerrar" title="Guardar y cerrar" onClick={() => void closeCompose(w.key)}>
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
        {popup && (
          <div className={s.outlookPopup} role="dialog" aria-label={titleOf(popup, provider)}>
            <div className={s.head}>
              <span className={s.headTitle}>{titleOf(popup, provider)}</span>
              <button type="button" className={s.headBtn} aria-label="Minimizar" title="Minimizar" onClick={() => toggleMinimized(popup.key)}><Minus size={16} /></button>
              <button type="button" className={s.headBtn} aria-label="Guardar y cerrar" title="Guardar y cerrar" onClick={() => void closeCompose(popup.key)}><X size={16} /></button>
            </div>
            {form(popup)}
          </div>
        )}
        {notice}
      </>
    )
  }

  // Gmail: de derecha a izquierda, la más nueva a la derecha
  const ordered = [...st.windows].reverse()
  const maximized = st.windows.find(w => w.maximized && !w.minimized) ?? null
  return (
    <>
      {st.windows.length > 0 && (
        <div className={s.dock} data-private>
          {ordered.map(w => w.minimized ? (
            <div key={w.key} className={`${s.win} ${s.winMin}`}>
              <div className={s.head} onClick={() => toggleMinimized(w.key)}>
                <span className={s.headTitle}>{titleOf(w, provider)}</span>
                <button type="button" className={s.headBtn} aria-label="Abrir" title="Abrir" onClick={e => { e.stopPropagation(); toggleMinimized(w.key) }}><ChevronUp size={16} /></button>
                <button type="button" className={s.headBtn} aria-label="Pantalla completa" title="Pantalla completa" onClick={e => { e.stopPropagation(); setMaximized(w.key, true) }}><Maximize2 size={15} /></button>
                <button type="button" className={s.headBtn} aria-label="Guardar y cerrar" title="Guardar y cerrar" onClick={e => { e.stopPropagation(); void closeCompose(w.key) }}><X size={16} /></button>
              </div>
            </div>
          ) : w.maximized ? null : (
            <div key={w.key} className={s.win} role="dialog" aria-label={titleOf(w, provider)} onFocus={() => st.active !== w.key && focusCompose(w.key)}>
              <div className={s.head} onClick={() => toggleMinimized(w.key)}>
                <span className={s.headTitle}>{titleOf(w, provider)}</span>
                <button type="button" className={s.headBtn} aria-label="Minimizar" title="Minimizar" onClick={e => { e.stopPropagation(); toggleMinimized(w.key) }}><Minus size={16} /></button>
                <button type="button" className={`${s.headBtn} ${s.desktopOnly}`} aria-label="Pantalla completa" title="Pantalla completa" onClick={e => { e.stopPropagation(); setMaximized(w.key, true) }}><Maximize2 size={15} /></button>
                <button type="button" className={s.headBtn} aria-label="Guardar y cerrar" title="Guardar y cerrar" onClick={e => { e.stopPropagation(); void closeCompose(w.key) }}><X size={16} /></button>
              </div>
              {form(w)}
            </div>
          ))}
        </div>
      )}
      {maximized && (
        <div className={s.scrim} onClick={() => setMaximized(maximized.key, false)}>
          <div className={s.big} role="dialog" aria-label={titleOf(maximized, provider)} onClick={e => e.stopPropagation()}>
            <div className={s.head}>
              <span className={s.headTitle}>{titleOf(maximized, provider)}</span>
              <button type="button" className={s.headBtn} aria-label="Minimizar" title="Minimizar" onClick={() => toggleMinimized(maximized.key)}><Minus size={16} /></button>
              <button type="button" className={s.headBtn} aria-label="Salir de pantalla completa" title="Salir de pantalla completa" onClick={() => setMaximized(maximized.key, false)}><Minimize2 size={15} /></button>
              <button type="button" className={s.headBtn} aria-label="Guardar y cerrar" title="Guardar y cerrar" onClick={() => void closeCompose(maximized.key)}><X size={16} /></button>
            </div>
            {form(maximized)}
          </div>
        </div>
      )}
      {notice}
    </>
  )
}
