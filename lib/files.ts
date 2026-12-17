/** Subir archivos desde el navegador y las direcciones de los que son públicos (solo servidor). */
import { getDb } from './database'

export type UploadTarget = { path: string; signedUrl: string; headers: Record<string, string> }

/** Dónde y con qué cabeceras sube el navegador un archivo directo al almacén (una sola vez). */
export async function uploadTarget(folder: string, path: string, file: { size: number; mime?: string }): Promise<UploadTarget> {
  const { data, error } = await getDb().storage.from(folder).createUploadTarget(path, file)
  if (error) throw error
  return { path, ...data }
}

/** Dirección de un archivo público (logos de tiendas y fotos de plantillas). */
export const publicFileUrl = (folder: string, path: string): string =>
  getDb().storage.from(folder).getPublicUrl(path).data.publicUrl
