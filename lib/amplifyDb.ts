import { createClient } from '@aws-amplifygen3/backend-client-js'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
import { amplifyFiles } from './amplifyFiles'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * La base de Amplify con la forma del cliente de Supabase: `.from()` y
 * `.rpc()` son los mismos (los dos hablan PostgREST). Entra como service_role
 * con la firma de AWS del servidor: no hay llave secreta que guardar. Las
 * cuentas no van aquí, sino en lib/accounts.
 *
 * Solo lo carga getServerSupabase() (lib/database.ts) cuando MATICES_DB=amplify.
 */
export function amplifyDatabase(fetchWith: typeof fetch): SupabaseClient {
  const url = process.env.AMPLIFY_BACKEND_URL
  if (!url) throw new Error('MATICES_DB=amplify necesita AMPLIFY_BACKEND_URL (Amplify la pone en cada publicación)')
  const db = createClient(url, { awsCredentialsProvider: fromNodeProviderChain(), global: { fetch: fetchWith } })
  return {
    from: db.from.bind(db),
    rpc: db.rpc.bind(db),
    storage: { from: amplifyFiles },
  } as unknown as SupabaseClient
}
