/**
 * Lo que cambia entre Supabase Storage y Amazon S3 al guardar archivos (solo
 * servidor). Lo demás (subir, leer, listar, borrar) es igual en los dos:
 * getServerSupabase().storage.from(carpeta).
 */
import { getServerSupabase } from './database'
import { usesAmplifyDb } from './databaseKind'
import type { amplifyFiles } from './amplifyFiles'

export type UploadTarget = { path: string; signedUrl: string; headers: Record<string, string> }

/** Dónde y con qué cabeceras sube el navegador un archivo directo al almacenamiento (una sola vez). */
export async function uploadTarget(folder: string, path: string, file: { size: number; mime?: string }): Promise<UploadTarget> {
  const bucket = getServerSupabase().storage.from(folder)
  if (usesAmplifyDb()) {
    const { data, error } = await (bucket as unknown as ReturnType<typeof amplifyFiles>).createUploadTarget(path, file)
    if (error) throw error
    return { path, ...data }
  }
  const { data, error } = await bucket.createSignedUploadUrl(path)
  if (error || !data) throw error ?? new Error('Sin dirección de subida')
  return { path, signedUrl: data.signedUrl, headers: { 'x-upsert': 'false' } }
}

/** Dirección de un archivo público (logos de tiendas y fotos de plantillas). */
export const publicFileUrl = (folder: string, path: string): string =>
  getServerSupabase().storage.from(folder).getPublicUrl(path).data.publicUrl
