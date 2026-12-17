import { createClient } from '@aws-amplifygen3/backend-client-js'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
import { amplifyFiles } from './amplifyFiles'
import { databaseFetch } from './serverTiming'

/**
 * La base de datos (Postgres de Amplify, por su API PostgREST) y el almacén de
 * archivos (lib/amplifyFiles.ts), solo para el servidor. Entra como
 * service_role con la firma de AWS: no hay llave secreta que guardar.
 *
 * Se salta RLS: el aislamiento entre tiendas y los permisos se aplican con el
 * contexto de requireStore() (lib/storeContext.ts). Los visitantes no tienen
 * permiso sobre ninguna tabla.
 */
function connect() {
  const url = process.env.AMPLIFY_BACKEND_URL
  if (!url) throw new Error('Falta AMPLIFY_BACKEND_URL (Amplify la pone en cada publicación; en tu computadora, ver README)')
  const db = createClient(url, { awsCredentialsProvider: fromNodeProviderChain(), global: { fetch: databaseFetch } })
  return { from: db.from.bind(db), rpc: db.rpc.bind(db), storage: { from: amplifyFiles } }
}

export type Db = ReturnType<typeof connect>

let client: Db | null = null
export const getDb = (): Db => client ??= connect()
