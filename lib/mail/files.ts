/**
 * Archivos de paso del correo (solo servidor), en el almacenamiento privado
 * «mail-files». Vercel no deja pasar más de 4.5 MB por petición, así que:
 *  · Adjuntos por enviar: el navegador los sube directo con una dirección
 *    firmada; al enviar se leen de aquí y se borran.
 *  · Adjuntos grandes por descargar: se dejan aquí un momento y el navegador
 *    los baja con una dirección que dura un minuto.
 * Todo vive bajo <user_id>/ y lo que quede suelto lo borra el cron diario.
 */
import { randomUUID } from 'node:crypto'
import { getServerSupabase } from '../supabase-server'
import type { UploadedAttachment } from './types'
import type { MimeAttachment } from './mime'

export const MAIL_FILES_BUCKET = 'mail-files'
const bucket = () => getServerSupabase().storage.from(MAIL_FILES_BUCKET)
const PATH_RE = /^([0-9a-f-]{36})\/(up|down)\/[0-9a-f-]{36}$/

export async function uploadUrl(uid: string): Promise<{ path: string; signedUrl: string }> {
  const path = `${uid}/up/${randomUUID()}`
  const { data, error } = await bucket().createSignedUploadUrl(path)
  if (error || !data) throw error ?? new Error('Sin dirección de subida')
  return { path, signedUrl: data.signedUrl }
}

/** Lee los adjuntos que subió esta persona (rechaza rutas de otra persona). */
export async function readUploads(uid: string, list: UploadedAttachment[]): Promise<MimeAttachment[]> {
  return Promise.all(list.map(async a => {
    const m = PATH_RE.exec(a.path)
    if (!m || m[1] !== uid || m[2] !== 'up') throw new Error('Adjunto inválido')
    const { data, error } = await bucket().download(a.path)
    if (error || !data) throw new Error('No encontramos un adjunto. Vuelve a adjuntarlo.')
    return { name: a.name, mime: a.mime, data: Buffer.from(await data.arrayBuffer()) }
  }))
}

export async function removeUploads(uid: string, paths: string[]): Promise<void> {
  const mine = paths.filter(p => PATH_RE.exec(p)?.[1] === uid)
  if (mine.length) await bucket().remove(mine).catch(() => {})
}

/** Deja un adjunto grande para descargarlo; la dirección dura 60 segundos. */
export async function stashDownload(uid: string, data: Buffer, name: string, mime: string): Promise<string> {
  const path = `${uid}/down/${randomUUID()}`
  const { error } = await bucket().upload(path, data, { contentType: mime, upsert: false })
  if (error) throw error
  const { data: signed, error: signError } = await bucket().createSignedUrl(path, 60, { download: name })
  if (signError || !signed) throw signError ?? new Error('Sin dirección firmada')
  return signed.signedUrl
}

/** Cron diario: borra lo que tenga más de un día (adjuntos que nunca se enviaron y descargas). */
export async function cleanupMailFiles(now = Date.now()): Promise<number> {
  const db = bucket()
  const { data: people } = await db.list('', { limit: 1000 })
  let removed = 0
  for (const person of people ?? []) {
    for (const kind of ['up', 'down']) {
      const { data: files } = await db.list(`${person.name}/${kind}`, { limit: 1000 })
      const old = (files ?? []).filter(f => {
        const at = Date.parse(f.created_at ?? f.updated_at ?? '')
        return Number.isFinite(at) && now - at > 24 * 3600_000
      }).map(f => `${person.name}/${kind}/${f.name}`)
      if (old.length) {
        await db.remove(old).catch(() => {})
        removed += old.length
      }
    }
  }
  return removed
}
