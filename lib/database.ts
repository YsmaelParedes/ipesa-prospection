import { databaseFetch } from './serverTiming'
import { usesAmplifyDb } from './databaseKind'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// ─── Cliente admin (service key) — para operaciones de datos en API routes ───
// Bypasses RLS: el aislamiento entre tiendas y los permisos se aplican en el
// servidor, con el contexto de requireStore() (lib/supabase-server.ts).
// anon/authenticated no tienen privilegios sobre las tablas.
// Con MATICES_DB=amplify, from() y rpc() van a la base de Amplify (lib/amplifyDb.ts).
let serviceClient: SupabaseClient | null = null
export function getServerSupabase(): SupabaseClient {
  if (serviceClient) return serviceClient
  if (usesAmplifyDb()) {
    // require: el cliente de AWS solo se carga donde se usa (nunca en Vercel)
    const { amplifyDatabase } = require('./amplifyDb') as typeof import('./amplifyDb')
    return serviceClient = amplifyDatabase(databaseFetch)
  }
  const key = process.env.SUPABASE_SERVICE_KEY
  if (!key) throw new Error('SUPABASE_SERVICE_KEY no está configurada en el entorno')
  serviceClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: databaseFetch } })
  return serviceClient
}
