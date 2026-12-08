/**
 * Llamadas a Gmail y Microsoft Graph con el acceso de la persona (solo
 * servidor): renueva el acceso si el proveedor lo rechaza y traduce los
 * errores a algo que la pantalla sabe explicar.
 */
import { accessToken, type MailAccountRow } from './account'
import { OAuthError } from './oauth'

export type MailErrorCode = 'reconnect' | 'rate' | 'not_found' | 'too_large' | 'provider' | 'scope'

export class MailApiError extends Error {
  constructor(message: string, readonly code: MailErrorCode, readonly status: number) { super(message) }
}

const MESSAGES: Record<MailErrorCode, string> = {
  reconnect: 'Tu correo se desconectó. Vuelve a conectarlo para seguir.',
  rate: 'Tu proveedor de correo pidió esperar un momento. Intenta de nuevo en unos segundos.',
  not_found: 'Ese correo ya no existe: tal vez lo borraste o lo moviste desde otro lado.',
  too_large: 'El correo es demasiado grande para enviarlo.',
  provider: 'Tu proveedor de correo no respondió. Intenta de nuevo.',
  scope: 'Para usar esto, vuelve a conectar tu correo y acepta el permiso de configuración.',
}

export const mailError = (code: MailErrorCode, status: number) => new MailApiError(MESSAGES[code], code, status)

type Init = RequestInit & { timeoutMs?: number }

async function token(account: MailAccountRow, force = false): Promise<string> {
  try {
    return await accessToken(account, force)
  } catch (error) {
    // invalid_grant: lo revocó, cambió su contraseña o venció → que vuelva a conectar
    if (error instanceof OAuthError && error.status < 500) throw mailError('reconnect', 409)
    throw mailError('provider', 502)
  }
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

export async function providerFetch(account: MailAccountRow, url: string, init: Init = {}): Promise<Response> {
  const run = async (t: string) => fetch(url, {
    ...init,
    headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${t}` },
    signal: AbortSignal.timeout(init.timeoutMs ?? 25_000),
    cache: 'no-store',
  })
  let res: Response
  try {
    res = await run(await token(account))
    if (res.status === 401) res = await run(await token(account, true))
    // Demasiadas peticiones juntas: un reintento corto
    if (res.status === 429 || res.status === 503) {
      const after = Math.min(3, Number(res.headers.get('Retry-After')) || 1)
      await wait(after * 1000)
      res = await run(await token(account))
    }
  } catch (error) {
    if (error instanceof MailApiError) throw error
    throw mailError('provider', 504)
  }
  if (res.ok) return res
  const detail = await res.text().catch(() => '')
  if (res.status === 401 || res.status === 403 && /insufficient|scope|permission/i.test(detail)) throw mailError('reconnect', 409)
  if (res.status === 404 || res.status === 410) throw mailError('not_found', 404)
  if (res.status === 413) throw mailError('too_large', 413)
  if (res.status === 429) throw mailError('rate', 429)
  console.error('[mail] proveedor', res.status, url.split('?')[0].replace(/\/[A-Za-z0-9_=-]{16,}/g, '/…'), detail.slice(0, 300))
  throw mailError('provider', 502)
}

export async function providerJson<T>(account: MailAccountRow, url: string, init: Init = {}): Promise<T> {
  const res = await providerFetch(account, url, init)
  if (res.status === 202 || res.status === 204) return {} as T
  const text = await res.text()
  return (text ? JSON.parse(text) : {}) as T
}

/** Corre `fn` sobre la lista con a lo más `limit` a la vez (los proveedores limitan cuántas peticiones juntas). */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}
