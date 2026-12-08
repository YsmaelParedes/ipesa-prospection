'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { SiGmail } from '@icons-pack/react-simple-icons'
import { Building2, Laptop, Mail, Monitor, PenLine } from 'lucide-react'
import { useSession } from '@/lib/profile'
import { useMailAccount } from '@/lib/mail/client'
import { openCompose } from '@/lib/mail/composeStore'
import { PROVIDER_LABEL } from '@/lib/mailAccess'
import s from './comercial.module.css'

// Sin espacios ni caracteres que rompan el enlace (?, &, #, comas): uno solo
const EMAIL_RE = /^[^\s@?&#,;<>"]+@[^\s@?&#,;<>"]+\.[^\s@?&#,;<>"]+$/

/** Asunto del correo nuevo: «Tienda · Cliente». */
const mailSubject = (store: string | null | undefined, client: string) => [store?.trim(), client].filter(Boolean).join(' · ')

/** El correo del contacto si sirve para abrir un correo nuevo; si no, ''. */
function emailOf(raw: string | null | undefined): string {
  const e = (raw ?? '').trim()
  return EMAIL_RE.test(e) ? e : ''
}

const enc = encodeURIComponent
const mailtoHref = (to: string, su: string) => `mailto:${to}?subject=${enc(su)}`

type Os = 'mac' | 'windows' | 'other'
function deviceOs(): Os {
  const ua = navigator.userAgent
  return /Macintosh|Mac OS X/.test(ua) ? 'mac' : /Windows/.test(ua) ? 'windows' : 'other'
}
const DEVICE: Record<Os, string> = { mac: 'tu Mac', windows: 'Windows', other: 'tu computadora' }

type Option = {
  key: OptionKey
  label: string
  sub: string
  /** Cómo se nombra en «Se abrió con …». */
  said: string
  icon: ReactNode
  cls: string
  /** Solo la app de la computadora: cómo hacer que sea Outlook. */
  tip?: string
  href: (to: string, su: string) => string
}
const KEYS = ['gmail', 'outlook', 'office', 'app', 'matices'] as const
type OptionKey = typeof KEYS[number]

/**
 * Con qué se abre el correo. «App de correo» es un enlace mailto: abre la app
 * PREDETERMINADA de la computadora (en Mac suele ser Mail, aunque Outlook esté
 * instalado), por eso se llama así y lleva cómo cambiarla. Sirve para cuentas
 * de la tienda en cualquier proveedor, como IONOS o GoDaddy. Las rutas de
 * ajustes van como las nombran Apple y Microsoft en español de Latinoamérica.
 */
function mailOptions(os: Os): Option[] {
  const AppIcon = os === 'mac' ? Laptop : Monitor
  return [
    { key: 'gmail', label: 'Gmail', sub: 'En el navegador', said: 'Gmail', cls: s.mailG,
      icon: <SiGmail color="default" title="" aria-hidden />,
      href: (to, su) => `https://mail.google.com/mail/?view=cm&fs=1&to=${enc(to)}&su=${enc(su)}` },
    { key: 'outlook', label: 'Hotmail u Outlook.com', sub: 'Cuenta personal, en el navegador', said: 'Hotmail u Outlook.com', cls: s.mailO,
      icon: <Mail aria-hidden />,
      href: (to, su) => `https://outlook.live.com/mail/0/deeplink/compose?to=${enc(to)}&subject=${enc(su)}` },
    { key: 'office', label: 'Outlook de empresa', sub: 'Microsoft 365, en el navegador', said: 'Outlook de empresa', cls: s.mailO,
      icon: <Building2 aria-hidden />,
      href: (to, su) => `https://outlook.office.com/mail/deeplink/compose?to=${enc(to)}&subject=${enc(su)}` },
    { key: 'app', label: `App de correo de ${DEVICE[os]}`, said: `la app de correo de ${DEVICE[os]}`, cls: s.mailApp,
      sub: os === 'mac' ? 'La predeterminada (normalmente Mail)' : 'La que tengas como predeterminada',
      icon: <AppIcon aria-hidden />,
      tip: os === 'mac' ? '¿Quieres que abra Outlook? En Mail › Configuración › General, elige Outlook en «Aplicación de correo predeterminado».'
        : os === 'windows' ? '¿Quieres que abra Outlook? En Configuración › Aplicaciones › Aplicaciones predeterminadas, elige Outlook.'
        : undefined,
      href: mailtoHref },
  ]
}

/** La opción que eligió esta persona en esta computadora (se abre directo la próxima vez). */
const PREF_KEY = (uid: string) => `matices:correo:${uid}`
function readPref(uid: string | undefined): OptionKey | null {
  if (!uid) return null
  try {
    const v = localStorage.getItem(PREF_KEY(uid))
    return KEYS.some(k => k === v) ? (v as OptionKey) : null
  } catch { return null }
}
function savePref(uid: string | undefined, key: OptionKey) {
  if (!uid) return
  try { localStorage.setItem(PREF_KEY(uid), key) } catch { /* sin almacenamiento: se vuelve a preguntar */ }
}
function openOption(key: OptionKey, href: string) {
  if (key === 'app') window.location.href = href
  else window.open(href, '_blank', 'noopener,noreferrer')
}

/** Computadora con mouse: ahí no siempre hay una app de correo configurada. */
function useDesktopPointer(): boolean {
  const [fine, setFine] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)')
    const sync = () => setFine(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return fine
}

/**
 * Botón «Correo», el único para todo el Sistema Comercial: abre un correo nuevo
 * con el asunto puesto, desde la cuenta del propio vendedor (Matices no envía
 * nada). Si el contacto tiene un correo válido ya va como destinatario; si no,
 * el vendedor lo escribe. En el celular abre su app de correo; en computadora
 * deja elegir Gmail u Outlook en el navegador o la app de correo predeterminada. La
 * elección se recuerda por persona y computadora: la próxima vez abre directo
 * y un aviso breve deja cambiarla. Al abrir, onOpen() deja la ficha lista
 * para registrar el correo.
 */
export function EmailButton({ email: raw, store, client, className, label, children, onOpen }: {
  /** El correo del contacto tal como está guardado (puede faltar o venir mal). */
  email: string | null | undefined
  /** Nombre de la tienda y del cliente, para el asunto. */
  store: string | null | undefined
  client: string
  className: string
  /** Para lectores de pantalla, ej. "Correo a Ferretería 33". */
  label?: string
  children: ReactNode
  onOpen: () => void
}) {
  const email = emailOf(raw)
  const subject = mailSubject(store, client)
  const desktop = useDesktopPointer()
  const uid = useSession()?.user.id
  // Con su Gmail u Outlook conectado en Correo, también se puede escribir sin salir de Matices
  const connected = useMailAccount().data?.account ?? null
  const [open, setOpen] = useState(false)
  // Después de abrir directo con la opción guardada: «Se abrió con … · Cambiar»
  const [notice, setNotice] = useState<OptionKey | null>(null)
  const [shown, setShown] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const close = (focus = false) => {
    setOpen(false); setShown(false)
    if (focus) btnRef.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(t)
  }, [notice])

  const writeInMatices = () => openCompose({ to: email ? [{ name: client, email }] : [], subject, focus: email ? 'text' : 'to' })

  function press() {
    if (open) { close(); return }
    const pref = readPref(uid)
    if (!pref || (pref === 'matices' && !connected)) { setOpen(true); return }
    if (pref === 'matices') { writeInMatices(); setNotice('matices'); onOpen(); return }
    const o = mailOptions(deviceOs()).find(x => x.key === pref)!
    openOption(o.key, o.href(email, subject))
    setNotice(o.key)
    onOpen()
  }

  // Se mide el menú ya dibujado: abre abajo del botón o arriba si no cabe
  useLayoutEffect(() => {
    if (!open) { setPos(null); return }
    const r = btnRef.current?.getBoundingClientRect()
    const m = menuRef.current
    if (!r || !m) return
    const W = m.offsetWidth, H = m.offsetHeight, M = 8
    const left = Math.min(Math.max(M, r.left + r.width / 2 - W / 2), window.innerWidth - W - M)
    const below = r.bottom + 6
    setPos({ top: below + H > window.innerHeight ? Math.max(M, r.top - 6 - H) : below, left })
  }, [open, email])

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => { setShown(true); menuRef.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus({ preventScroll: true }) }, 0)
    const outside = (e: PointerEvent) => {
      const n = e.target as Node
      if (!menuRef.current?.contains(n) && !btnRef.current?.contains(n)) close()
    }
    const away = () => close()
    document.addEventListener('pointerdown', outside)
    window.addEventListener('resize', away)
    window.addEventListener('scroll', away, true)
    return () => {
      clearTimeout(t)
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('resize', away)
      window.removeEventListener('scroll', away, true)
    }
  }, [open, email])

  if (!desktop) {
    return (
      <a href={mailtoHref(email, subject)} className={className} aria-label={label}
        onClick={e => { e.stopPropagation(); onOpen() }}>{children}</a>
    )
  }

  const onMenuKey = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'Escape') { e.preventDefault(); close(true) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus() }
    else if (e.key === 'Tab') close()
  }

  // Solo en computadora y ya en el navegador (el menú y el aviso no se dibujan en el servidor)
  const options = open || notice ? mailOptions(deviceOs()) : []

  return (
    <>
      <button ref={btnRef} type="button" className={className} aria-label={label} aria-haspopup="menu" aria-expanded={open}
        onClick={e => { e.stopPropagation(); press() }}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation() }}>
        {children}
      </button>
      {notice && !open && btnRef.current && createPortal(
        <div className={s.mailNotice} role="status" onClick={e => e.stopPropagation()}
          style={{ top: btnRef.current.getBoundingClientRect().bottom + 6, left: Math.max(8, btnRef.current.getBoundingClientRect().left) }}>
          Se abrió con {notice === 'matices' ? 'Correo de Matices' : options.find(o => o.key === notice)?.said}.
          <button type="button" onClick={() => { setNotice(null); setOpen(true) }}>Cambiar</button>
        </div>,
        document.body,
      )}
      {open && createPortal(
        <div ref={menuRef} role="menu" aria-label="Abrir el correo con" className={`${s.mailMenu} ${shown && pos ? s.mailMenuShown : ''}`}
          style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: 'hidden' }}
          onKeyDown={onMenuKey} onClick={e => e.stopPropagation()}>
          <p className={s.mailMenuHead}>Abrir el correo con</p>
          {!email && <p className={s.mailMenuNote}>Sin correo guardado: lo escribes al abrir.</p>}
          {connected && (
            <>
              <button type="button" role="menuitem" className={`${s.mailOpt} ${s.press}`} style={{ border: 0, background: 'transparent', font: 'inherit', cursor: 'pointer' }}
                onClick={() => { savePref(uid, 'matices'); close(); writeInMatices(); onOpen() }}>
                <span className={`${s.mailBadge} ${s.mailApp}`} aria-hidden="true"><PenLine /></span>
                <span><b>Escribir desde Matices</b><small>Con tu {PROVIDER_LABEL[connected.provider]} conectado</small></span>
              </button>
              <hr className={s.mailSep} />
            </>
          )}
          {options.map(o => (
            <div key={o.key}>
              {o.key === 'app' && <hr className={s.mailSep} />}
              <a role="menuitem" href={o.href(email, subject)} className={`${s.mailOpt} ${s.press}`}
                {...(o.key === 'app' ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                onClick={() => { savePref(uid, o.key); close(); onOpen() }}>
                <span className={`${s.mailBadge} ${o.cls}`} aria-hidden="true">{o.icon}</span>
                <span><b>{o.label}</b><small>{o.sub}</small></span>
              </a>
              {o.tip && <p className={s.mailTip}>{o.tip}</p>}
            </div>
          ))}
          <p className={s.mailMenuFoot}>La próxima vez se abre directo con la que elijas.</p>
        </div>,
        document.body,
      )}
    </>
  )
}
