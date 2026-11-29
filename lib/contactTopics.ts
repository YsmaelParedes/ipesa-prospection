import { EMAILS, type EmailKind } from './legal'

/**
 * Temas del formulario de /inicio/contacto y a qué buzón llega cada uno
 * (lib/legal.ts EMAILS). Lo comparten la página y app/api/public/contact.
 */
export type ContactTopicId = 'ventas' | 'soporte' | 'whatsapp' | 'facturacion' | 'privacidad' | 'otro'

export const CONTACT_TOPICS: { id: ContactTopicId; label: string; desc: string; inbox: EmailKind }[] = [
  { id: 'ventas', label: 'Planes y precios', desc: 'Qué plan te conviene, la prueba o una demostración', inbox: 'hola' },
  { id: 'soporte', label: 'Soporte', desc: 'Algo no funciona o no sabes cómo hacerlo', inbox: 'soporte' },
  { id: 'whatsapp', label: 'WhatsApp', desc: 'Conectar tu número, plantillas o campañas', inbox: 'soporte' },
  { id: 'facturacion', label: 'Facturación', desc: 'Cobros, facturas (CFDI) y cambios de plan', inbox: 'facturacion' },
  { id: 'privacidad', label: 'Privacidad', desc: 'Tus datos o borrar tu cuenta', inbox: 'privacidad' },
  { id: 'otro', label: 'Otra cosa', desc: 'Lo que no entre en las anteriores', inbox: 'hola' },
]

export const contactTopic = (id: unknown) => CONTACT_TOPICS.find(t => t.id === id) ?? null

export const contactInbox = (id: ContactTopicId) => EMAILS[CONTACT_TOPICS.find(t => t.id === id)?.inbox ?? 'hola']

/** Topes de cada campo (el servidor recorta o rechaza lo que pase). */
export const CONTACT_MAX = { name: 80, store: 120, phone: 20, message: 4000 } as const
export const CONTACT_MIN_MESSAGE = 10
