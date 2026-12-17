import { amplifyAccounts } from './amplify'
import type { Accounts } from './types'

export type * from './types'

/** Las cuentas de Matices, que guarda Amplify. */
export const accounts = (): Accounts => amplifyAccounts
