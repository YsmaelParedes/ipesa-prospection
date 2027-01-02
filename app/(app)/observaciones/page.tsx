import { redirect } from 'next/navigation'
import { isOperator } from '@/lib/operators'
import { getSessionUser } from '@/lib/storeContext'
import { ObservationsView } from './ObservationsView'

/** Lo que mandan las tiendas desde el botón «Observaciones». Solo la ve quien opera la plataforma (lib/operators.ts). */
export default async function ObservacionesPage() {
  const user = await getSessionUser()
  if (!user || !(await isOperator(user.id))) redirect('/')
  return <ObservationsView />
}
