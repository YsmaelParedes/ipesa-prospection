import { unstable_cache } from 'next/cache'
import { CLOCK_NOW, CLOCK_TAG, clockText } from '@/lib/clock'

/**
 * GET /reloj.txt — cuándo toca la siguiente tarea automática: una hora ISO,
 * «nada» o «ahora» (ver lib/clock.ts). Se guarda en la red de Amplify hasta que
 * clockChanged() la invalida, y termina en .txt para que tampoco pase por
 * proxy.ts. Es pública y solo dice una hora: ni de quién ni de qué.
 * Se recalcula cada 6 horas aunque nadie avise, por si un cambio se perdiera.
 */
export const dynamic = 'force-static'
export const revalidate = 21600

const current = unstable_cache(
  // Al compilar no se consulta la base: la primera vuelta del reloj lo calcula
  async () => process.env.NEXT_PHASE === 'phase-production-build' ? CLOCK_NOW : clockText(),
  ['reloj'],
  { tags: [CLOCK_TAG], revalidate: 21600 },
)

export async function GET() {
  return new Response(await current(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
