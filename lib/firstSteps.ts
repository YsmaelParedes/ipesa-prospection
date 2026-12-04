/**
 * Primeros pasos: la lista del widget de abajo a la derecha.
 *
 * Cada paso se palomea solo cuando la persona de verdad lo hizo (lo dice el
 * servidor con sus datos); no hay forma de marcarlo a mano. El administrador
 * deja lista la tienda; el vendedor aprende lo de todos los días.
 * Recorridos cortos: 5 pasos o menos.
 */

export type FirstStepId = 'whatsapp' | 'clientes' | 'chat' | 'llamada' | 'recordatorio' | 'cotizacion' | 'equipo'

export type FirstStep = {
  id: FirstStepId
  title: string
  text: string
  /** Texto del botón que lleva a hacerlo */
  cta: string
  href: string
  /** Lo que tarda, más o menos */
  time: string
  done: boolean
}

type StepDef = Omit<FirstStep, 'done'>

const STEPS: Record<FirstStepId, StepDef> = {
  whatsapp:     { id: 'whatsapp',     title: 'Conecta tu WhatsApp',          text: 'Atiende a tus clientes con el número de tu tienda.', cta: 'Conectar', href: '/configuracion?tab=whatsapp', time: '2 min' },
  clientes:     { id: 'clientes',     title: 'Agrega tus clientes',          text: 'Uno por uno o importa tu lista de Excel.', cta: 'Agregar', href: '/contactos', time: '3 min' },
  chat:         { id: 'chat',         title: 'Responde un chat de WhatsApp', text: 'Contesta a un cliente desde Conversaciones, con el número de la tienda.', cta: 'Abrir WhatsApp', href: '/whatsapp', time: '1 min' },
  llamada:      { id: 'llamada',      title: 'Registra tu primera llamada',  text: 'Llama a un cliente desde Sistema Comercial y anota qué pasó y cuándo volver a llamarle.', cta: 'Ir a Hoy', href: '/comercial', time: '1 min' },
  recordatorio: { id: 'recordatorio', title: 'Programa un recordatorio',     text: 'Anota en la Agenda algo que no quieras olvidar, con día y hora.', cta: 'Ir a la Agenda', href: '/recordatorios', time: '1 min' },
  cotizacion:   { id: 'cotizacion',   title: 'Haz tu primera cotización',    text: 'Arma una cotización y mándala por WhatsApp, correo o enlace.', cta: 'Cotizar', href: '/cotizaciones', time: '2 min' },
  equipo:       { id: 'equipo',       title: 'Invita a tu equipo',           text: 'Cada vendedor entra con su propio acceso.', cta: 'Invitar', href: '/configuracion?tab=equipo', time: '1 min' },
}

export type FirstStepsAccess = {
  isAdmin: boolean
  /** El plan incluye WhatsApp (Cubeta) */
  planWhatsApp: boolean
  /** El número de la tienda está conectado y encendido */
  whatsappOn: boolean
  /** El plan admite más de un usuario */
  team: boolean
}

/** Qué pasos le tocan a esta persona, en orden. */
export function firstStepIds(a: FirstStepsAccess): FirstStepId[] {
  if (a.isAdmin) {
    return [
      ...(a.planWhatsApp ? ['whatsapp' as const] : []),
      'clientes', 'llamada', 'cotizacion',
      ...(a.team ? ['equipo' as const] : []),
    ]
  }
  return [...(a.whatsappOn ? ['chat' as const] : []), 'llamada', 'recordatorio', 'cotizacion']
}

/** La lista con lo hecho. Un paso sin dato cuenta como pendiente. */
export function firstSteps(ids: FirstStepId[], done: Partial<Record<FirstStepId, boolean>>): FirstStep[] {
  return ids.map(id => ({ ...STEPS[id], done: !!done[id] }))
}

/** El que sigue: el primero sin hacer (null si ya terminó). */
export function nextStep(steps: FirstStep[]): FirstStep | null {
  return steps.find(s => !s.done) ?? null
}
