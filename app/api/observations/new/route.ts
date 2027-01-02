import { NextResponse } from 'next/server'
import { requireOperator } from '@/lib/operators'
import { countNew } from '@/lib/observationsServer'
import { serverError } from '@/lib/validation'

/** GET /api/observations/new — cuántas siguen en «Nueva»: el número del menú del operador. */
export async function GET() {
  const user = await requireOperator()
  if (user instanceof Response) return user
  try {
    return NextResponse.json({ n: await countNew() })
  } catch (error) {
    return serverError('GET /api/observations/new', error)
  }
}
