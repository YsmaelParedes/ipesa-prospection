'use client'

/* Oportunidades en lista, con el formato de Contactos: en qué va cada una, lo
   cotizado y lo que se espera vender, hace cuánto no se le contacta, qué sigue y
   quién la lleva. Ganadas y Perdidas llevan sus propias columnas. */

import { Check, X } from 'lucide-react'
import { initials } from '@/components/CrmUI'
import { fmtDayShort } from '@/lib/agenda'
import { nextStepWhen } from '@/lib/contactList'
import { STAGE_INFO, expectedOf, isStale, opportunityDetail, type Opportunity, type Stage } from '@/lib/opportunities'
import { ClientLink, type OpenOpportunity } from './OppBoard'
import { bizName, money } from './ui'
import l from '@/components/list/list.module.css'
import o from './oportunidades.module.css'

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

/** Encabezados (también los usa el skeleton). `closed`: solo ganadas o solo perdidas. */
export function OppHead({ closed, owner }: { closed: Extract<Stage, 'ganada' | 'perdida'> | null; owner: boolean }) {
  return (
    <thead>
      <tr>
        <th scope="col">Cliente</th>
        {closed ? (
          <>
            <th scope="col" className={l.right}>{closed === 'ganada' ? 'Vendido' : 'Cotizado'}</th>
            <th scope="col">{closed === 'ganada' ? 'Se vendió' : 'Se perdió'}</th>
            <th scope="col">{closed === 'ganada' ? 'Nota' : 'Motivo'}</th>
          </>
        ) : (
          <>
            <th scope="col">Avance</th>
            <th scope="col" className={l.right}>Cotizado</th>
            <th scope="col" className={cx(l.right, o.colExpected)}>Esperado</th>
            <th scope="col">Sin contacto</th>
            <th scope="col">Siguiente paso</th>
          </>
        )}
        <th scope="col">{owner ? <span className={l.ownerHead}>Responsable</span> : <span className="sr-only">Cómo terminó</span>}</th>
      </tr>
    </thead>
  )
}

export function OppTable({ list, today, closed, owner, actions, onOpen }: {
  list: readonly Opportunity[]
  today: string
  closed: Extract<Stage, 'ganada' | 'perdida'> | null
  owner: boolean
  /** Ganada y Perdida al pasar por el renglón. */
  actions: boolean
  onOpen: OpenOpportunity
}) {
  const none = <span className={l.muted}>—</span>
  return (
    <table className={cx(l.t, o.table)}>
      <OppHead closed={closed} owner={owner} />
      <tbody>
        {list.map(x => {
          const info = STAGE_INFO[x.stage]
          const detail = closed ? opportunityDetail({ ...x, note: null }) : opportunityDetail(x)
          const when = x.next_action_at ? nextStepWhen(x.next_action_at, today) : null
          const quoted = x.stage === 'cotizacion'
          return (
            <tr key={x.key} className={x.id ? undefined : o.gone} onClick={() => x.id && onOpen(x)}>
              <td>
                <div className={l.who}>
                  <span className={l.ava} aria-hidden="true">{initials(bizName(x))}</span>
                  <div className={l.whoText}>
                    <ClientLink x={x} onOpen={onOpen} className={l.name} />
                    {detail && <span className={l.sub}>{detail}</span>}
                  </div>
                </div>
              </td>
              {closed ? (
                <>
                  <td className={cx(l.right, l.money)}>{x.amount ? <b>{money(x.amount)}</b> : <span className={l.muted}>Sin monto</span>}</td>
                  <td className={l.nowrap}>{x.closed_on ? fmtDayShort(x.closed_on, today) : none}</td>
                  <td className={o.note}>{x.note || none}</td>
                </>
              ) : (
                <>
                  <td><span className={l.stage} style={{ background: info.bg, color: info.color }}>{info.one}</span></td>
                  <td className={cx(l.right, l.money)}>{x.amount ? <b>{money(x.amount)}</b> : <span className={l.muted}>{quoted ? 'Sin monto' : 'Sin cotizar'}</span>}</td>
                  <td className={cx(l.right, l.money, o.colExpected)}>{quoted && x.amount ? money(expectedOf([x])) : ''}</td>
                  <td className={cx(l.nowrap, isStale(x) && o.lateText)}>{x.days_idle === null ? none : x.days_idle === 0 ? 'Hoy' : `${x.days_idle} ${x.days_idle === 1 ? 'día' : 'días'}`}</td>
                  <td>{when
                    ? <div className={l.step}><b>{x.next_action || 'Dar seguimiento'}</b><span className={cx(when.tone === 'late' && l.late, when.tone === 'today' && l.today)}>{when.label}</span></div>
                    : <span className={quoted ? o.warnText : l.muted}>{quoted ? 'Sin seguimiento' : 'Sin programar'}</span>}</td>
                </>
              )}
              <td className={cx(l.colActs, actions && quoted && l.hasActs)}>
                {owner && <span className={l.owner}>{x.owner_name || <span className={l.muted}>Sin asignar</span>}</span>}
                {actions && quoted && (
                  <div className={l.acts}>
                    <button type="button" className={cx(l.act, l.press, o.actWin)} title="Ganada" aria-label={`Ganada: ${bizName(x)}`} onClick={e => { e.stopPropagation(); onOpen(x, 'venta') }}><Check aria-hidden="true" /></button>
                    <button type="button" className={cx(l.act, l.press)} title="Perdida" aria-label={`Perdida: ${bizName(x)}`} onClick={e => { e.stopPropagation(); onOpen(x, 'cotizacion_perdida') }}><X aria-hidden="true" /></button>
                  </div>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
