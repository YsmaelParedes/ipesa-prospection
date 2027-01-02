import { Readable } from 'node:stream'
import {
  DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { siteOrigin } from './siteOrigin'

/**
 * Archivos en Amazon S3 (solo lo que usa la app). Las cinco carpetas
 * (store-assets, whatsapp-media, mail-files, quote-files y observation-files) son
 * el primer tramo de la ruta dentro de un solo bucket privado: scripts/aws/files.mjs lo crea y lo
 * conecta a Amplify, que da permisos al servidor sin llaves.
 */
type Result<T> = Promise<{ data: T; error: null } | { data: null; error: Error }>
type FileInfo = { name: string; created_at: string | null; updated_at: string | null }

let client: S3Client | null = null
function s3() {
  const Bucket = process.env.BUCKET_NAME
  const region = process.env.BUCKET_REGION
  if (!Bucket || !region) throw new Error('Faltan BUCKET_NAME y BUCKET_REGION (las pone la integración s3 de Amplify)')
  // Sin sumas automáticas: irían firmadas en la dirección y el navegador no las manda
  client ??= new S3Client({ region, requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' })
  return { client, Bucket }
}

async function attempt<T>(run: () => Promise<T>): Result<T> {
  try { return { data: await run(), error: null } } catch (error) { return { data: null, error: error as Error } }
}

const attachment = (name: string) =>
  `attachment; filename="${name.replace(/[^\x20-\x7e]|["\\%]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`

export function amplifyFiles(folder: string) {
  const key = (path: string) => {
    if (!path || path.startsWith('/') || path.split('/').some(p => p === '..' || p === '.')) throw new Error('Ruta de archivo inválida')
    return `${folder}/${path}`
  }
  return {
    upload: (path: string, body: Uint8Array, { contentType, upsert = false }: { contentType?: string; upsert?: boolean } = {}) => attempt(async () => {
      const { client, Bucket } = s3()
      await client.send(new PutObjectCommand({ Bucket, Key: key(path), Body: body, ContentType: contentType, ...(upsert ? {} : { IfNoneMatch: '*' }) }))
      return { path }
    }),

    download: (path: string) => attempt(async () => {
      const { client, Bucket } = s3()
      const file = await client.send(new GetObjectCommand({ Bucket, Key: key(path) }))
      return new Blob([await file.Body!.transformToByteArray() as Uint8Array<ArrayBuffer>], { type: file.ContentType })
    }),

    remove: (paths: string[]) => attempt(async () => {
      const { client, Bucket } = s3()
      for (let i = 0; i < paths.length; i += 1000) {
        const { Errors } = await client.send(new DeleteObjectsCommand({
          Bucket, Delete: { Quiet: true, Objects: paths.slice(i, i + 1000).map(p => ({ Key: key(p) })) },
        }))
        if (Errors?.length) throw new Error(`${Errors[0].Key}: ${Errors[0].Message}`)
      }
      return []
    }),

    /** Lo que hay directamente dentro de `prefix`: archivos y, sin fechas, carpetas. `search`: el nombre empieza así. */
    list: (prefix = '', { limit = 100, search = '' }: { limit?: number; search?: string } = {}) => attempt(async () => {
      const { client, Bucket } = s3()
      const base = prefix ? `${key(prefix)}/` : `${folder}/`
      const found: FileInfo[] = []
      let token: string | undefined
      do {
        const page = await client.send(new ListObjectsV2Command({
          Bucket, Prefix: base + search, Delimiter: '/', MaxKeys: Math.min(1000, limit - found.length), ContinuationToken: token,
        }))
        for (const p of page.CommonPrefixes ?? []) found.push({ name: p.Prefix!.slice(base.length, -1), created_at: null, updated_at: null })
        for (const o of page.Contents ?? []) {
          const at = o.LastModified?.toISOString() ?? null
          found.push({ name: o.Key!.slice(base.length), created_at: at, updated_at: at })
        }
        token = page.NextContinuationToken
      } while (token && found.length < limit)
      return found
    }),

    createSignedUrl: (path: string, seconds: number, { download }: { download?: string } = {}) => attempt(async () => {
      const { client, Bucket } = s3()
      const Key = key(path)
      // Si el archivo no existe, aquí se sabe (la firma sola no lo revisa)
      await client.send(new HeadObjectCommand({ Bucket, Key }))
      return { signedUrl: await getSignedUrl(client, new GetObjectCommand({ Bucket, Key, ...(download ? { ResponseContentDisposition: attachment(download) } : {}) }), { expiresIn: seconds }) }
    }),

    /**
     * Dirección para que el navegador suba un archivo: solo ese peso y tipo
     * (van firmados) y una sola vez (If-None-Match: no reemplaza).
     */
    createUploadTarget: (path: string, { size, mime }: { size: number; mime?: string }) => attempt(async () => {
      const { client, Bucket } = s3()
      const signedUrl = await getSignedUrl(
        client,
        new PutObjectCommand({ Bucket, Key: key(path), ContentLength: size, ...(mime ? { ContentType: mime } : {}), IfNoneMatch: '*' }),
        { expiresIn: 15 * 60, signableHeaders: new Set(['host', 'content-length', 'if-none-match', ...(mime ? ['content-type'] : [])]), unhoistableHeaders: new Set(['if-none-match']) },
      )
      return { signedUrl, headers: { 'If-None-Match': '*' } }
    }),

    getPublicUrl: (path: string) => ({ data: { publicUrl: `${siteOrigin('')}/archivos/${folder}/${path}` } }),
  }
}

/** Un archivo público para entregarlo desde /archivos (app/archivos); null si no existe. */
export async function openAmplifyFile(path: string): Promise<{ body: ReadableStream; type: string; size: number; etag: string } | null> {
  const { client, Bucket } = s3()
  try {
    const file = await client.send(new GetObjectCommand({ Bucket, Key: path }))
    return {
      body: Readable.toWeb(file.Body as Readable) as ReadableStream,
      type: file.ContentType ?? 'application/octet-stream', size: file.ContentLength ?? 0, etag: file.ETag ?? '',
    }
  } catch (error) {
    if (['NoSuchKey', 'NotFound'].includes((error as Error).name)) return null
    throw error
  }
}
