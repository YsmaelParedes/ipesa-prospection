'use client'

/* La lista de Plantillas: qué dice cada una, en qué la tiene WhatsApp y cómo le
   ha ido. En el celular, dos renglones. */

import Link from 'next/link'
import { templateTitle } from '@/lib/campaignWizard'
import type { ManagedTemplate } from '@/lib/whatsappTemplates'
import { CATEGORY_LABEL, StatusBadge, fmt, keyOf, languageLabel, type TemplateStats } from './ui'
import l from '@/components/list/list.module.css'
import s from './plantillas.module.css'

/** Encabezados (también los usa el skeleton). */
export function TemplateHead() {
  return (
    <thead>
      <tr>
        <th scope="col">Plantilla</th>
        <th scope="col">Tipo</th>
        <th scope="col" className={l.hide940}>Idioma</th>
        <th scope="col">Estado</th>
        <th scope="col" className={l.right}>Enviados</th>
        <th scope="col" className={l.right}>Leídos</th>
        <th scope="col" className={l.right}>Respondieron</th>
      </tr>
    </thead>
  )
}

export function TemplateTable({ list, stats, onOpen }: { list: readonly ManagedTemplate[]; stats: Map<string, TemplateStats> | null; onOpen: (key: string) => void }) {
  const none = <span className={l.muted}>—</span>
  return (
    <table className={`${l.t} ${l.two}`}>
      <TemplateHead />
      <tbody>
        {list.map(t => {
          const st = stats?.get(t.name)
          return (
            <tr key={t.id || keyOf(t)} onClick={() => onOpen(keyOf(t))}>
              <td className={l.cMain}>
                <Link href={`/plantillas?t=${encodeURIComponent(keyOf(t))}`} className={l.name} onClick={e => e.stopPropagation()}>{templateTitle(t.name)}</Link>
                {t.bodyPreview && <span className={`${l.sub} ${s.preview}`}>{t.bodyPreview}</span>}
              </td>
              <td className={l.cMeta}>{CATEGORY_LABEL[t.category ?? ''] ?? t.category ?? none}{st && <span className={l.onlyNarrow}> · {fmt(st.replied)} de {fmt(st.sent)} respondieron</span>}</td>
              <td className={l.hide940}>{languageLabel(t.language)}</td>
              <td className={l.cSide}><StatusBadge status={t.status} /></td>
              <td className={`${l.right} ${l.nowrap}`}>{st ? fmt(st.sent) : none}</td>
              <td className={`${l.right} ${l.nowrap}`}>{st ? fmt(st.seen) : none}</td>
              <td className={`${l.right} ${l.nowrap}`}>{st ? <b className={l.strong}>{fmt(st.replied)}</b> : none}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
