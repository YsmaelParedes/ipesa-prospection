'use client'

/* La lista de Campañas: a cuántas personas, a cuántas les llegó, cuántas la
   leyeron y respondieron, y si le falta alguien. En el celular, dos renglones. */

import Link from 'next/link'
import { SiWhatsapp } from '@icons-pack/react-simple-icons'
import { templateTitle } from '@/lib/campaignWizard'
import { bundleLabel, type CampaignBundle } from '@/lib/campaignGroups'
import { Badge } from '@/components/list/parts'
import { campaignWhen } from './when'
import l from '@/components/list/list.module.css'

const fmt = (n: number) => n.toLocaleString('es-MX')

/** Encabezados (también los usa el skeleton). */
export function CampaignHead() {
  return (
    <thead>
      <tr>
        <th scope="col">Campaña</th>
        <th scope="col">Fecha</th>
        <th scope="col" className={l.right}>Personas</th>
        <th scope="col" className={l.right}>Llegó</th>
        <th scope="col" className={l.right}>Leyeron</th>
        <th scope="col" className={l.right}>Respondieron</th>
        <th scope="col">Estado</th>
      </tr>
    </thead>
  )
}

export function CampaignTable({ list, left, hrefOf, onOpen }: {
  list: readonly CampaignBundle[]
  /** A cuántas personas les falta el mensaje. */
  left: (c: CampaignBundle) => number
  hrefOf: (c: CampaignBundle) => string
  onOpen: (c: CampaignBundle) => void
}) {
  return (
    <table className={`${l.t} ${l.two}`}>
      <CampaignHead />
      <tbody>
        {list.map(c => {
          const label = bundleLabel(c.labels)
          const missing = left(c)
          return (
            <tr key={c.key} onClick={() => onOpen(c)}>
              <td className={l.cMain}>
                <div className={l.who}>
                  <span className={`${l.ico} ${l.wa}`} aria-hidden="true"><SiWhatsapp /></span>
                  <div className={l.whoText}>
                    <Link href={hrefOf(c)} className={l.name} onClick={e => e.stopPropagation()}>{templateTitle(c.template)}</Link>
                    {label && <span className={l.sub}>{label}</span>}
                  </div>
                </div>
              </td>
              <td className={`${l.nowrap} ${l.cMeta}`}>{campaignWhen(c.startedAt)}<span className={l.onlyNarrow}> · {fmt(c.replied)} {c.replied === 1 ? 'respondió' : 'respondieron'}</span></td>
              <td className={`${l.right} ${l.nowrap} ${l.cSide}`}><b className={l.strong}>{fmt(c.total)}</b><span className={l.onlyNarrow}> {c.total === 1 ? 'persona' : 'personas'}</span></td>
              <td className={`${l.right} ${l.nowrap}`}>{fmt(c.total - c.failed)}</td>
              <td className={`${l.right} ${l.nowrap}`}>{fmt(c.seen)}</td>
              <td className={`${l.right} ${l.nowrap}`}><b className={l.strong}>{fmt(c.replied)}</b></td>
              <td className={l.cTag}>{missing ? <Badge tone="warn">{missing === 1 ? 'Falta 1' : `Faltan ${fmt(missing)}`}</Badge> : <Badge tone="ok">Enviada</Badge>}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
