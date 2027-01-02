'use client'

/**
 * Las fotos de una observación, en el navegador: tomar la pantalla, leer un
 * archivo, poner las marcas y dejarla en JPG de un tamaño que se pueda mandar.
 * Lo que se tapa se pinta sobre la foto antes de enviarla: nunca sale del
 * equipo. Al volver a dibujarla también se pierden los datos ocultos del
 * archivo (dónde y con qué se tomó).
 */
import { MAX_PHOTO_BYTES } from './observations'

/** Un recuadro rojo («caja») o negro («tapa»); todo en % de la foto. */
export type Mark = { k: 'caja' | 'tapa'; x: number; y: number; w: number; h: number }
export type Photo = { id: string; url: string; blob: Blob; marks: Mark[] }

const MAX_SIDE = 2000
const CAPTURE_MS = 20_000
/** El grosor del recuadro rojo, según el lado más largo de la foto: 3 px en la ventana para marcar. */
const LINE = 3 / 880

/** Lo que no sale en la foto: la propia ventana, la marca de agua del vendedor y el texto de los correos. */
const HIDDEN = ['[data-observation]', '.copy-watermark', '[data-private]']

function draw(source: CanvasImageSource, width: number, height: number, marks: Mark[] = [], maxSide = MAX_SIDE): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Este navegador no puede dibujar la foto')
  ctx.fillStyle = '#fff'  // un PNG transparente saldría en negro
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  const line = Math.max(3, Math.round(LINE * Math.max(canvas.width, canvas.height)))
  for (const m of marks) {
    const [x, y, w, h] = [m.x * canvas.width, m.y * canvas.height, m.w * canvas.width, m.h * canvas.height].map(v => v / 100)
    if (m.k === 'tapa') {
      const edge = Math.max(1, Math.round(line / 3))
      ctx.fillStyle = '#8F8F8E'
      ctx.fillRect(x, y, w, h)
      ctx.fillStyle = '#131313'
      ctx.fillRect(x + edge, y + edge, Math.max(0, w - 2 * edge), Math.max(0, h - 2 * edge))
      continue
    }
    ctx.strokeStyle = '#E50A26'
    ctx.lineWidth = line
    ctx.strokeRect(x + line / 2, y + line / 2, Math.max(1, w - line), Math.max(1, h - line))
  }
  return canvas
}

/** Sin canvas.toBlob: Chrome lo deja para cuando no tiene nada que hacer y puede tardar más de un segundo por foto. */
function toJpeg(canvas: HTMLCanvasElement, quality: number): Blob {
  const [head, data] = canvas.toDataURL('image/jpeg', quality).split(',')
  if (!head.startsWith('data:image/jpeg') || !data) throw new Error('No se pudo guardar la foto')
  return new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: 'image/jpeg' })
}

function toPhoto(canvas: HTMLCanvasElement): Photo {
  const blob = toJpeg(canvas, 0.92)
  return { id: crypto.randomUUID(), url: URL.createObjectURL(blob), blob, marks: [] }
}

/** Abre un archivo de imagen. El navegador ya la endereza según cómo se tomó. */
async function open(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Una foto subida o pegada. Lanza si el archivo no es una imagen que este navegador abra. */
export async function photoFromFile(file: Blob): Promise<Photo> {
  const img = await open(file)
  return toPhoto(draw(img, img.naturalWidth, img.naturalHeight))
}

/**
 * La pantalla tal como se ve, sin pedir permiso: se vuelve a dibujar a partir
 * de la página (pedirle la pantalla al navegador muestra un aviso cada vez y
 * en el celular no existe). Lanza si no se puede o si tarda demasiado.
 */
export async function photoOfScreen(): Promise<Photo> {
  const { snapdom } = await import('@zumer/snapdom')
  const capture = async () => {
    const shot = await snapdom(document.documentElement, { clip: 'viewport', exclude: HIDDEN, invalidate: true, embedFonts: true, dpr: 1, scale: Math.min(2, window.devicePixelRatio || 1) })
    return shot.toCanvas()
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('La captura tardó demasiado')), CAPTURE_MS) })
  try {
    const canvas = await Promise.race([capture(), late])
    return toPhoto(draw(canvas, canvas.width, canvas.height))
  } finally {
    clearTimeout(timer)
  }
}

/** Como se manda: con sus marcas ya pintadas y en el peso que recibe el servidor. */
export async function photoToSend({ blob, marks }: Photo): Promise<Blob> {
  const img = await open(blob)
  for (let side = MAX_SIDE; ; side = Math.round(side * 0.7)) {
    const canvas = draw(img, img.naturalWidth, img.naturalHeight, marks, side)
    for (const quality of [0.85, 0.7, 0.55]) {
      const out = toJpeg(canvas, quality)
      if (out.size <= MAX_PHOTO_BYTES) return out
    }
    if (side < 400) throw new Error('La foto pesa demasiado')
  }
}
