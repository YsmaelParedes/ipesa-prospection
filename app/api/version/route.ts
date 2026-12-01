import { NextResponse } from 'next/server'
import { CURRENT_VERSION } from '@/lib/changelog'

/**
 * GET /api/version — la versión publicada. La app abierta la compara con la
 * suya para actualizarse sola (lib/useAppUpdate.ts). Se genera una vez por
 * publicación: no gasta funciones del servidor.
 */
export const dynamic = 'force-static'

export function GET() {
  return NextResponse.json({ version: CURRENT_VERSION })
}
