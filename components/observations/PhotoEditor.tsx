'use client'

import { useRef, useState } from 'react'
import { EyeOff, Square, Undo2 } from 'lucide-react'
import type { Mark, Photo } from '@/lib/observationPhotos'
import s from './observations.module.css'

/** Una foto con sus marcas encima (las medidas van en %, así sirven a cualquier tamaño). */
export function MarkedPhoto({ src, marks, alt }: { src: string; marks: Mark[]; alt: string }) {
  return (
    <span className={s.photo}>
      <img src={src} alt={alt} draggable={false} />
      {marks.map((m, i) => <span key={i} className={m.k === 'tapa' ? s.cover : s.box} style={{ left: `${m.x}%`, top: `${m.y}%`, width: `${m.w}%`, height: `${m.h}%` }} />)}
    </span>
  )
}

type Point = { x: number; y: number }
const TOOLS = [
  { k: 'caja', label: 'Marcar', icon: Square, hint: 'Arrastra para encerrar en rojo lo que falla.' },
  { k: 'tapa', label: 'Tapar', icon: EyeOff, hint: 'Arrastra para cubrir un nombre o un teléfono.' },
] as const

const rect = (k: Mark['k'], a: Point, b: Point): Mark =>
  ({ k, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) })

/** Encerrar en rojo lo que falla o cubrir en negro lo que no se debe ver. Cada marca se guarda al soltar. */
export function PhotoEditor({ photo, titleId, onChange, onDone }: {
  photo: Photo
  titleId: string
  onChange: (marks: (m: Mark[]) => Mark[]) => void
  onDone: () => void
}) {
  const [tool, setTool] = useState<Mark['k']>('caja')
  const [drag, setDrag] = useState<{ from: Point; to: Point } | null>(null)
  const area = useRef<HTMLDivElement>(null)

  const at = (e: React.PointerEvent): Point => {
    const r = area.current!.getBoundingClientRect()
    const pct = (v: number) => Math.max(0, Math.min(100, v * 100))
    return { x: pct((e.clientX - r.left) / r.width), y: pct((e.clientY - r.top) / r.height) }
  }
  const drop = () => {
    if (!drag) return
    const mark = rect(tool, drag.from, drag.to)
    setDrag(null)
    if (mark.w > 1 && mark.h > 1) onChange(m => [...m, mark])   // un toque sin arrastrar no marca nada
  }

  return (
    <>
      <div className={s.bar}>
        <h3 id={titleId} className="sr-only">Marcar o tapar en la foto</h3>
        {TOOLS.map(t => (
          <button key={t.k} type="button" className={s.kind} aria-pressed={tool === t.k} onClick={() => setTool(t.k)}><t.icon size={16} aria-hidden="true" />{t.label}</button>
        ))}
        <button type="button" className="btn btn-ghost" onClick={() => onChange(m => m.slice(0, -1))} disabled={!photo.marks.length} aria-label="Deshacer">
          <Undo2 size={16} aria-hidden="true" /><span className={s.wide}>Deshacer</span>
        </button>
        <span className={s.toolHint}>{TOOLS.find(t => t.k === tool)!.hint}</span>
        <button type="button" className={`btn btn-primary ${s.done}`} onClick={onDone}>Listo</button>
      </div>
      <div className={s.canvas}>
        <div ref={area} className={s.area}
          onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); setDrag({ from: p, to: p }) }}
          onPointerMove={e => { if (drag) { const to = at(e); setDrag({ from: drag.from, to }) } }}
          onPointerUp={drop} onPointerCancel={() => setDrag(null)}>
          <MarkedPhoto src={photo.url} marks={drag ? [...photo.marks, rect(tool, drag.from, drag.to)] : photo.marks} alt="La foto que vas a mandar" />
        </div>
      </div>
    </>
  )
}
