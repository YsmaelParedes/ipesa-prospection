'use client'

import { CircleAlert, FileText, Globe, MapPinOff, ShieldAlert, Unplug, type LucideIcon } from 'lucide-react'
import { APP_NAME } from '@/lib/brand'
import s from './WhatsAppMetaRules.module.css'

export type MetaRule = { icon: LucideIcon; title: string; text: string; tone?: 'warn' }

/**
 * Lo que Meta exige o puede hacer con una cuenta de WhatsApp conectada a la
 * API (vale para cualquier plataforma, no solo para la nuestra), con el número
 * ya conectado (Configuración › WhatsApp).
 * `coexistence`: el número también se usa en la app WhatsApp Business del celular.
 */
export function metaRules(coexistence: boolean): MetaRule[] {
  const rules: MetaRule[] = []
  if (coexistence) {
    rules.push({
      icon: ShieldAlert, tone: 'warn',
      title: 'Tu número también está en el celular',
      text: 'Meta puede suspender las cuentas que usan WhatsApp Business en el celular y en una plataforma al mismo tiempo, y la app del celular podría dejar de funcionar. Es un riesgo de Meta para todas las cuentas así.',
    })
  }
  rules.push(
    {
      icon: Globe,
      title: 'Mantén el sitio web real de tu negocio',
      text: 'En la ventana de Meta pon tu sitio web o la dirección de tu página de Facebook o Instagram. No elijas «Mi negocio no tiene sitio web»: la cuenta puede quedarse pendiente mucho tiempo o ser restringida.',
    },
    {
      icon: FileText,
      title: 'El nombre debe ser igual al de tu registro',
      text: 'Escribe el nombre del negocio tal como aparece en tu constancia de situación fiscal o en el documento con el que lo registraste. Si no coincide, Meta puede limitar tus mensajes.',
    },
    {
      icon: Unplug,
      title: 'Meta puede desconectarla después',
      text: `Aunque la conexión quede lista, Meta puede desconectar la cuenta por sus revisiones. ${APP_NAME} no puede evitarlo ni revertirlo; si pasa, vuelve a conectarla desde Configuración › WhatsApp.`,
    },
    COUNTRIES,
  )
  return rules
}

const COUNTRIES: MetaRule = {
  icon: MapPinOff,
  title: 'Países donde no llegan los mensajes',
  text: 'Meta no entrega estos mensajes a números de Cuba, Irán, Siria, Corea del Norte ni de Crimea, Donetsk y Luhansk. A esos clientes solo puedes escribirles desde la app del celular.',
}

/**
 * Antes de conectar (la ventana que sale al entrar a WhatsApp sin conectar):
 * el riesgo del celular aparte, porque aún no se elige el tipo de número, y lo
 * demás según cuándo importa.
 */
export const BEFORE_RISK: MetaRule = {
  icon: ShieldAlert, tone: 'warn',
  title: 'Si ya usas WhatsApp Business en tu celular',
  text: 'Usarlo en el celular y en una plataforma al mismo tiempo tiene un riesgo: Meta puede suspender esas cuentas y la app del celular podría dejar de funcionar. Es un riesgo de Meta para todas las cuentas así.',
}

export const BEFORE_GROUPS: { title: string; rules: MetaRule[] }[] = [
  {
    title: 'Al llenar la ventana de Meta',
    rules: [
      {
        icon: Globe,
        title: 'Escribe el sitio web real de tu negocio',
        text: 'O la dirección de tu página de Facebook o Instagram. No elijas «Mi negocio no tiene sitio web»: la cuenta puede quedarse pendiente mucho tiempo o ser restringida.',
      },
      {
        icon: FileText,
        title: 'El nombre debe ser igual al de tu registro',
        text: 'Tal como aparece en tu constancia de situación fiscal o en el documento con el que lo registraste. Si no coincide, Meta puede limitar tus mensajes.',
      },
      {
        icon: CircleAlert,
        title: 'Si no te deja continuar, lee el mensaje en rojo',
        text: 'Ahí Meta dice por qué no se puede conectar la cuenta.',
      },
    ],
  },
  {
    title: 'Después de conectar',
    rules: [
      {
        icon: Unplug,
        title: 'Meta puede desconectarla después',
        text: `Por sus revisiones, aunque la conexión haya quedado lista. ${APP_NAME} no puede evitarlo; si pasa, vuelve a conectarla desde Configuración › WhatsApp.`,
      },
      {
        icon: MapPinOff,
        title: 'Países donde no llegan los mensajes',
        text: 'Cuba, Irán, Siria, Corea del Norte, Crimea, Donetsk y Luhansk. A esos clientes escríbeles desde la app del celular.',
      },
    ],
  },
]

export function WhatsAppMetaRules({ coexistence }: { coexistence: boolean }) {
  return (
    <div className={s.wrap}>
      <ul className={s.rules}>
        {metaRules(coexistence).map(r => (
          <li key={r.title} className={r.tone === 'warn' ? s.warn : undefined}>
            <span className={s.ico}><r.icon aria-hidden="true" /></span>
            <span><strong>{r.title}</strong>{r.text}</span>
          </li>
        ))}
      </ul>
      <p className={s.who}>Son reglas de Meta, la empresa de WhatsApp: {APP_NAME} no puede cambiarlas ni pedir excepciones. Si algo no te queda claro, escríbenos y lo revisamos contigo.</p>
    </div>
  )
}
