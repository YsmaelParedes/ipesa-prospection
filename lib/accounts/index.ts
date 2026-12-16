import { usesAmplifyDb } from '../databaseKind'
import type { Accounts } from './types'

export type * from './types'

/** Las cuentas van con los datos: con MATICES_DB=amplify las dos están en Amplify. */
export function accounts(): Accounts {
  // require: cada versión solo se carga donde se usa
  return usesAmplifyDb()
    ? (require('./amplify') as typeof import('./amplify')).amplifyAccounts
    : (require('./supabase') as typeof import('./supabase')).supabaseAccounts
}
