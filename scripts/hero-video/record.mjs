/**
 * Graba el video «Un día con Matices» de la portada de Ayuda (public/video/matices-demo.{mp4,webm,jpg} y
 * matices-demo-movil.mp4, más chico para celulares).
 *
 *   node scripts/hero-video/record.mjs [carpeta temporal] [--mismas-tomas]
 *
 * 1. capture.mjs abre la app de este proyecto con datos inventados (sample.mjs) y toma sus pantallas.
 * 2. stage.html las anima. Cada cuadro se calcula con seek(segundos), así que se graban en paralelo.
 * 3. ffmpeg arma el .mp4 y el .webm; la portada es el primer cuadro, igual al último.
 *
 * Vuelve a correrlo cuando cambie el diseño de esas pantallas. `--mismas-tomas` se salta el paso 1
 * (para ajustar solo la animación). Necesita Playwright con Chromium y ffmpeg con libx264 y libvpx-vp9.
 */
import { execFile } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, rm, stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { capture } from './capture.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const run = promisify(execFile)
const OUT = path.resolve(import.meta.dirname, '../../public/video')
const SIZE = { width: 960, height: 640 }, SCALE = 1.75, FPS = 60   // 1680×1120
const args = process.argv.slice(2), same = args.includes('--mismas-tomas')
const work = path.resolve(args.find(a => !a.startsWith('--')) ?? await mkdtemp(path.join(os.tmpdir(), 'hero-video-')))
const frames = path.join(work, 'cuadros')
const step = (() => { let t = Date.now(); return what => { console.log(`${what} (${((Date.now() - t) / 1000).toFixed(0)} s)`); t = Date.now() } })()

if (!same) { await capture(chromium, work); step('Tomas de la app') }
await copyFile(path.join(import.meta.dirname, 'stage.html'), path.join(work, 'stage.html'))
await rm(frames, { recursive: true, force: true })
await mkdir(frames, { recursive: true })

/* Cuadros: un navegador por núcleo, cada uno con su tramo */
const workers = Math.max(1, Math.min(8, os.availableParallelism()))
const total = await Promise.all(Array.from({ length: workers }, async (_, w) => {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: SCALE })
    page.on('pageerror', e => { throw e })
    await page.goto(pathToFileURL(path.join(work, 'stage.html')).href)
    await page.evaluate(() => window.ready)
    const count = Math.round(await page.evaluate(() => window.DURATION) * FPS)
    for (let i = Math.floor(count * w / workers); i < Math.floor(count * (w + 1) / workers); i++) {
      await page.evaluate(t => window.seek(t), i / FPS)
      await page.screenshot({ path: path.join(frames, `${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 97 })
    }
    return count
  } finally { await browser.close() }
})).then(counts => counts[0])
step(`${total} cuadros`)

/* Colores en BT.709, para que se vean igual en todos los navegadores; sin accurate_rnd los blancos salen verdosos */
const color = (size = '') => ['-vf', `scale=${size}in_range=full:out_range=tv:out_color_matrix=bt709:flags=bicubic+accurate_rnd+full_chroma_int,format=yuv420p`, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']
const ffmpeg = (...a) => run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...a])
const source = size => ['-framerate', String(FPS), '-i', path.join(frames, '%05d.jpg'), ...color(size), '-an']
const h264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-refs', '4', '-level', '4.2', '-movflags', '+faststart']
const file = end => path.join(OUT, `matices-demo${end}`)
await mkdir(OUT, { recursive: true })
await Promise.all([
  ffmpeg(...source(), ...h264, file('.mp4')),
  ffmpeg(...source('1080:720:'), ...h264, file('-movil.mp4')),
  ffmpeg(...source(), '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '48', '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1', '-tile-columns', '2', file('.webm')),
  ffmpeg('-i', path.join(frames, '00000.jpg'), '-q:v', '4', file('.jpg')),
])
step('Video')
for (const end of ['.mp4', '-movil.mp4', '.webm', '.jpg']) console.log(`  ${file(end)}  ${((await stat(file(end))).size / 1e6).toFixed(2)} MB`)
