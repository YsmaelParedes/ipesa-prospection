import { createHash } from 'node:crypto'

/**
 * ¿La contraseña ya apareció en una filtración? Se pregunta a la
 * lista pública de Have I Been Pwned (el servicio de cuentas no lo revisa). Solo
 * salen los primeros 5 caracteres de su resumen SHA-1, nunca la contraseña.
 * Si la lista no responde, no se detiene a nadie.
 */
export async function isLeakedPassword(password: string): Promise<boolean> {
  const hash = createHash('sha1').update(password).digest('hex').toUpperCase()
  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true', 'User-Agent': 'web-app' }, cache: 'no-store', signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return false
    // Los renglones de relleno vienen con 0 apariciones
    return (await res.text()).split('\n').some(line => {
      const [rest, times] = line.trim().split(':')
      return rest === hash.slice(5) && times !== '0'
    })
  } catch {
    return false
  }
}
