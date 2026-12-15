'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { AppWindow, PictureInPicture2, Undo2 } from 'lucide-react'
import { useMailOnly } from '@/lib/appFrame'
import { bringMailBack, focusMailWindow, openMailWindow, returnToMatices, showInMailWindow } from '@/lib/mail/mailWindow'
import s from './correo.module.css'

/** «Abrir en otra ventana» o, en la ventana de Correo, «Regresar a Matices». */
export function OwnWindowButton() {
  const alone = useMailOnly(usePathname())
  const label = alone ? 'Regresar a Matices' : 'Abrir en otra ventana'
  return (
    <button type="button" className={`btn btn-ghost ${s.ownWindow}`} title={label} aria-label={label}
      onClick={() => { if (alone) void returnToMatices(); else openMailWindow(window.location.search) }}>
      {alone ? <Undo2 size={16} aria-hidden="true" /> : <PictureInPicture2 size={16} aria-hidden="true" />}
      <span>{label}</span>
    </button>
  )
}

/** La sección Correo mientras el correo está en su propia ventana. */
export function MailElsewhere() {
  const router = useRouter()
  const search = useSearchParams().toString()
  const [busy, setBusy] = useState(false)
  // Llegó aquí por un correo en particular (desde la ficha de un cliente): se muestra allá
  useEffect(() => {
    if (!search) return
    showInMailWindow(`?${search}`)
    router.replace('/correo', { scroll: false })
  }, [search, router])
  const here = async () => {
    setBusy(true)
    const back = await bringMailBack()
    setBusy(false)
    if (back) router.replace(`/correo${back}`, { scroll: false })
  }
  return (
    <div className={s.elsewhere} role="status">
      <span className={s.elsewhereIcon}><AppWindow size={30} aria-hidden="true" /></span>
      <h2>Tu correo está abierto en otra ventana</h2>
      <div className={s.elsewhereBtns}>
        <button type="button" className="btn btn-primary" onClick={focusMailWindow}>Ir a esa ventana</button>
        <button type="button" className="btn btn-ghost" onClick={() => void here()} disabled={busy}>Verlo aquí</button>
      </div>
    </div>
  )
}
