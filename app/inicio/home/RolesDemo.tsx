'use client'

import { useState } from 'react'
import { Check, Lock, X } from 'lucide-react'
import { demoUsed } from '../demos/shared'
import h from './home.module.css'

/**
 * La misma pantalla vista por un administrador y por un vendedor: qué puede
 * hacer cada quien con la base. Igual que en la app (CopyGuard y los permisos
 * de Contactos): exportar, importar y borrar son solo de administradores.
 */
type Role = 'admin' | 'seller'

const SELLER = 'Luis Herrera'
const CAN: Record<Role, { ok: boolean; text: string }[]> = {
  admin: [
    { ok: true, text: 'Ve a todos los clientes y a todo el equipo' },
    { ok: true, text: 'Importa y exporta en Excel' },
    { ok: true, text: 'Decide quién entra y con qué permisos' },
    { ok: true, text: 'Quita el acceso a quien ya no trabaja contigo' },
  ],
  seller: [
    { ok: true, text: 'Atiende a sus clientes y su agenda' },
    { ok: false, text: 'No exporta, no importa y no borra' },
    { ok: false, text: 'No puede copiar ni imprimir' },
    { ok: true, text: 'Trabaja con su nombre marcado en la pantalla' },
  ],
}
const TOOLS = {
  Importar: { admin: 'Matices reconoce las columnas de tu Excel y tú confirmas.', seller: 'Importar es solo para administradores.' },
  Exportar: { admin: 'Tu base completa se descarga en Excel.', seller: 'Exportar es solo para administradores.' },
  Borrar: { admin: 'Tú decides qué contactos se borran.', seller: 'Borrar es solo para administradores.' },
} as const
type Tool = keyof typeof TOOLS

const CONTACTS = [
  ['Karen López', 'Hogar · Puebla', '222 555 0199'],
  ['Constructora Ríos', 'Constructora · Atlixco', '244 220 8890'],
  ['Arq. Andrea Solís', 'Arquitecta · Cholula', '222 410 5762'],
  ['Hotel Las Palmas', 'Empresa · Puebla', '222 300 1122'],
]

export function RolesDemo({ title, text }: { title: React.ReactNode; text: string }) {
  const [role, setRole] = useState<Role>('admin')
  const [tool, setTool] = useState<Tool | null>(null)
  const seller = role === 'seller'
  const change = (r: Role) => { setRole(r); setTool(null); demoUsed('roles') }

  return (
    <div className={h.side} data-demo="roles">
      <div>
        <h2 className={h.h2}>{title}</h2>
        <p className={h.sub}>{text}</p>
        <div className={h.roles} role="group" aria-label="Ver la pantalla como">
          <button type="button" aria-pressed={!seller} onClick={() => change('admin')}>Administrador</button>
          <button type="button" aria-pressed={seller} onClick={() => change('seller')}>Vendedor</button>
        </div>
        <ul key={role} className={`${h.can} ${h.in}`} aria-live="polite">
          {CAN[role].map(c => <li key={c.text} className={c.ok ? h.canYes : h.canNo}>{c.ok ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}{c.text}</li>)}
        </ul>
      </div>
      <div className={h.base}>
        <div className={h.baseHead}>
          <b>Contactos</b>
          {(Object.keys(TOOLS) as Tool[]).map(t => (
            // Con candado se puede tocar igual: dice por qué no se puede
            <button key={t} type="button" aria-disabled={seller} className={seller ? h.locked : undefined} onClick={() => { setTool(t); demoUsed('roles') }}>
              {seller && <Lock aria-hidden="true" />}{t}
            </button>
          ))}
        </div>
        <p className={`${h.baseNote} ${tool && seller ? h.baseNo : ''}`} role="status">{tool ? TOOLS[tool][role] : 'Toca Importar, Exportar o Borrar.'}</p>
        <div className={h.baseRows}>
          {CONTACTS.map(([name, sub, tel]) => (
            <div key={name}><span><b>{name}</b><small>{sub}</small></span><span>{tel}</span></div>
          ))}
          {seller && <div className={`${h.marks} ${h.in}`} aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <span key={i}>{SELLER}</span>)}</div>}
        </div>
      </div>
    </div>
  )
}
