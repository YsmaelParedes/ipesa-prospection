import { broadcastContextChange, clearQueryCache } from './apiClient'
import { closeMailWindow } from './mail/mailWindow'
import { currentUserId, invalidateSession } from './profile'
import { rememberDevicePush } from './pushClient'

/**
 * Cerrar sesión en el navegador. Antes da de baja las notificaciones push de
 * este dispositivo: en un equipo compartido, quien entre después no debe
 * recibir los avisos (nombres de clientes, mensajes) del usuario anterior.
 * Se anota que esta persona los tenía, para reactivarlos cuando vuelva a entrar.
 */
export async function signOut(redirectTo: string | null = '/login') {
  // La ventana de Correo se cierra también, antes de salir para que alcance a guardar lo que se escribía
  await closeMailWindow()
  clearQueryCache()
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i)
      if (key?.startsWith('crm:wa-draft:')) sessionStorage.removeItem(key)
    }
  } catch {}
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (sub) {
      const userId = currentUserId()
      if (userId) await rememberDevicePush(userId, sub.endpoint).catch(() => {})
      await fetch('/api/push/subscribe', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {})
      await sub.unsubscribe()
    }
  } catch {}
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
  invalidateSession(false)
  broadcastContextChange()
  if (redirectTo) window.location.href = redirectTo
  else window.location.reload()
}
