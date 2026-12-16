/**
 * Opciones de las cookies de sesión. Solo el servidor las lee (no hay cliente
 * de cuentas en el navegador), así que van httpOnly: un script de la página no
 * puede robar el token de sesión.
 */
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
}

// Con «__Host-» el navegador solo acepta la cookie por https y de este mismo sitio
const PREFIX = SESSION_COOKIE_OPTIONS.secure ? '__Host-' : ''
/** Cookies de las cuentas de Amplify (las de Supabase se llaman sb-*). */
export const SESSION_COOKIE = `${PREFIX}matices_session`
/** Contraseña correcta, falta el código de la verificación en dos pasos. */
export const CODE_COOKIE = `${PREFIX}matices_codigo`

/** Huella de la cookie de sesión, sin validarla: solo para contar peticiones por persona. */
export function sessionFingerprint(cookies: { name: string; value: string }[]): string | null {
  const c = cookies.find(x => x.name === SESSION_COOKIE || (x.name.startsWith('sb-') && x.name.includes('auth-token')))
  return c?.value ? c.value.slice(-48) : null
}
