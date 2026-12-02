/**
 * Verificación en dos pasos con una app de autenticación (TOTP de Supabase).
 * Es opcional pero muy recomendada: al iniciar sesión, MFA_PAGE la sugiere a
 * quien no la tiene. Quien ya la activó SIEMPRE necesita el código: con solo
 * la contraseña su sesión queda en «aal1» y únicamente sirve para
 * verificarse; con el código pasa a «aal2».
 *
 * Aquí solo se lee el JWT, sin validarlo: el proxy lo usa para decidir a qué
 * página mandar, y la API lo exige en getSessionUser(), que además valida el
 * token y trae los factores al día con Supabase Auth.
 */
export type Aal = 'aal1' | 'aal2'

export const MFA_PAGE = '/verificacion'

export function aalOf(token: string | null | undefined): Aal | null {
  const part = token?.split('.')[1]
  if (!part) return null
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '=')))
    return claims.aal === 'aal2' || claims.aal === 'aal1' ? claims.aal : null
  } catch {
    return null
  }
}

/** La persona activó la verificación y esta sesión aún no tiene el código. */
export function needsMfa(factors: readonly { status: string }[] | null | undefined, token: string | null | undefined): boolean {
  return !!factors?.some(f => f.status === 'verified') && aalOf(token) !== 'aal2'
}
