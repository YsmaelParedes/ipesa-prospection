import { NextResponse, type NextRequest } from 'next/server'
import { openAmplifyFile } from '@/lib/amplifyFiles'
import { usesAmplifyDb } from '@/lib/databaseKind'
import { serverError } from '@/lib/validation'

type Ctx = { params: Promise<{ folder: string; path: string[] }> }

const PUBLIC_FOLDERS = ['store-assets', 'whatsapp-media']
// Solo imágenes: el resto del almacén es privado y se ve con direcciones firmadas
const IMAGE_PATH = /^(?:[0-9a-f-]{36}\/)?[\w.-]{1,540}\.(?:png|jpe?g|webp)$/

/**
 * GET /archivos/<carpeta>/<ruta> — logos de tiendas y fotos de plantillas, que
 * ven el navegador y WhatsApp. Con Amplify el almacén es privado y Matices los
 * entrega; en Supabase tienen su propia dirección y esta ruta no existe.
 * El nombre de un logo nunca se repite y las fotos llevan ?v=: se guardan un año.
 */
export async function GET(req: NextRequest, { params }: Ctx) {
  const { folder, path } = await params
  const name = path.join('/')
  const notFound = () => new NextResponse('No encontrado', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  if (!usesAmplifyDb() || !PUBLIC_FOLDERS.includes(folder) || !IMAGE_PATH.test(name)) return notFound()
  try {
    const file = await openAmplifyFile(`${folder}/${name}`)
    if (!file) return notFound()
    const forever = folder === 'store-assets' || req.nextUrl.searchParams.has('v')
    return new NextResponse(file.body, {
      headers: {
        'Content-Type': file.type, 'Content-Length': String(file.size), ETag: file.etag,
        'Cache-Control': forever ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
        'Content-Security-Policy': "default-src 'none'",
      },
    })
  } catch (error) {
    return serverError('GET /archivos', error, 'No se pudo abrir la imagen')
  }
}
