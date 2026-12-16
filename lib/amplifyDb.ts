import { createClient } from '@aws-amplifygen3/backend-client-js'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
import type { SupabaseClient } from '@supabase/supabase-js'

/** Lo que aún no se muda responde con un error claro, nunca contra Supabase (p. ej. borrar cuentas reales desde una prueba). */
const pending = (what: string) => async () => ({ data: null, error: new Error(`${what}: todavía no disponible en Amplify`) })
const pendingApi = (what: string, extra: object = {}): never =>
  new Proxy(extra, { get: (own, name) => Reflect.get(own, name) ?? pending(what) }) as never

/**
 * La base de Amplify con la forma del cliente de Supabase: `.from()` y
 * `.rpc()` son los mismos (los dos hablan PostgREST). Entra como service_role
 * con la firma de AWS del servidor: no hay llave secreta que guardar.
 *
 * Solo lo carga getServerSupabase() cuando MATICES_DB=amplify.
 */
export function amplifyDatabase(fetchWith: typeof fetch): SupabaseClient {
  const url = process.env.AMPLIFY_BACKEND_URL
  if (!url) throw new Error('MATICES_DB=amplify necesita AMPLIFY_BACKEND_URL (Amplify la pone en cada publicación)')
  const db = createClient(url, { awsCredentialsProvider: fromNodeProviderChain(), global: { fetch: fetchWith } })
  return {
    from: db.from.bind(db),
    rpc: db.rpc.bind(db),
    storage: { from: () => pendingApi('Archivos', { getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
    auth: { admin: pendingApi('Cuentas', { mfa: pendingApi('Cuentas') }) },
  } as unknown as SupabaseClient
}
