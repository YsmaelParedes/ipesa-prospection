/**
 * Interruptor de la mudanza a AWS: MATICES_DB=amplify usa la base de Amplify;
 * sin la variable (Vercel, producción) sigue Supabase. Mueve los datos y las
 * cuentas (lib/accounts), que van juntos; los archivos todavía no están
 * (ver lib/amplifyDb.ts).
 */
export function usesAmplifyDb(): boolean {
  const kind = process.env.MATICES_DB
  if (kind && kind !== 'amplify' && kind !== 'supabase') throw new Error(`MATICES_DB no conoce «${kind}»: usa amplify o supabase`)
  return kind === 'amplify'
}
