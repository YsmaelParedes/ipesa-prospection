/**
 * Cómo volver a permitir los avisos cuando el equipo los bloqueó. Con el
 * permiso negado el navegador ya no vuelve a preguntar: «Activar avisos» no
 * puede hacer nada hasta que la persona los permita en los ajustes de su
 * equipo, y ese lugar cambia según el equipo y el navegador.
 */

export type PushDevice = {
  ua: string
  platform: string
  maxTouchPoints: number
  /** Abierta como app instalada (Agregar al Dock, Agregar a inicio, Instalar). */
  standalone: boolean
  host: string
}

export type BlockedHelp = { steps: string[]; extra?: string }

export function blockedPushHelp(d: PushDevice): BlockedHelp {
  const ios     = /iPad|iPhone|iPod/.test(d.ua) || (d.platform === 'MacIntel' && d.maxTouchPoints > 1)
  const android = /Android/i.test(d.ua)
  const mac     = !ios && /Macintosh|Mac OS X/.test(d.ua)
  const safari  = /Safari\//.test(d.ua) && !/Chrome|Chromium|CriOS|FxiOS|Firefox|Edg|OPR/.test(d.ua)

  // Nombres como los usa Apple en español de Latinoamérica («Configuración», no «Ajustes»)
  if (ios) return {
    steps: [
      'Abre la app Configuración del iPhone o iPad.',
      'Entra a Notificaciones › Matices y activa «Permitir notificaciones».',
      'Vuelve a Matices y toca «Activar avisos».',
    ],
  }
  if (mac && safari && d.standalone) return {
    steps: [
      'En la barra de menús haz clic en Matices › Configuración › Privacidad y permite las notificaciones.',
      'Abre el menú Apple › Configuración del Sistema › Notificaciones, elige «Matices» y activa «Permitir notificaciones».',
      'Cierra Matices (Cmd + Q), vuelve a abrirla y toca «Activar avisos».',
    ],
    extra: 'Si en Privacidad no aparecen las notificaciones, borra la app Matices y vuelve a agregarla desde Safari: botón Compartir › Agregar al Dock.',
  }
  if (mac && safari) return {
    steps: [
      'En la barra de menús abre Safari › Configuración › Sitios web.',
      `Elige Notificaciones y cambia ${d.host} a «Permitir».`,
      'Recarga la página y toca «Activar avisos».',
    ],
  }
  if (android && d.standalone) return {
    steps: [
      'Mantén presionado el ícono de Matices y toca «Información de la app».',
      'Entra a Notificaciones y actívalas.',
      'Vuelve a Matices y toca «Activar avisos».',
    ],
  }
  if (d.standalone) return {
    steps: [
      'Arriba a la derecha de la app, abre el menú (los tres puntos) › Información de la app.',
      'Activa Notificaciones.',
      'Toca «Activar avisos».',
    ],
  }
  return {
    steps: [
      `Toca el ícono a la izquierda de la dirección (${d.host}).`,
      'Activa Notificaciones o cámbialas a «Permitir».',
      'Recarga la página y toca «Activar avisos».',
    ],
  }
}

/** Lee el equipo actual (solo en el navegador). */
export function currentPushDevice(): PushDevice {
  return {
    ua: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone: window.matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    host: window.location.hostname,
  }
}
