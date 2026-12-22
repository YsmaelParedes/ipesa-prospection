/**
 * Plantillas mientras carga: la lista con las mismas clases que la pantalla real.
 */
import { Loading, Sk, SkText, skRows, skWidth } from '@/components/Skeleton'
import { BarSkeleton, ViewTabsSkeleton } from '@/components/list/parts'
import { TemplateHead } from './TemplateTable'
import l from '@/components/list/list.module.css'

export function TemplateTableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <Loading label="Cargando plantillas…">
      <table className={`${l.t} ${l.two}`}>
        <TemplateHead />
        <tbody>
          {skRows(rows, i => (
            <tr key={i}>
              <td className={`${l.cMain} ${l.skMain}`}><span className={l.name}><SkText w={skWidth(i, 0.9)} style={{ maxWidth: 230 }} /></span><span className={l.sub}><SkText w="100%" style={{ maxWidth: 300 }} /></span></td>
              <td className={l.cMeta}><SkText w={62} /></td>
              <td className={l.hide940}><SkText w={92} /></td>
              <td className={l.cSide}><Sk w={86} h={22} r={4} style={{ display: 'inline-block' }} /></td>
              <td className={l.right}><SkText w={28} inline /></td>
              <td className={l.right}><SkText w={28} inline /></td>
              <td className={l.right}><SkText w={24} inline /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Loading>
  )
}

/** Toda la pantalla (al entrar a /plantillas). */
export function TemplatesPageSkeleton() {
  return (
    <>
      <div className={l.head}><h2>Plantillas</h2><div className={l.headTools}><Sk w={40} h={40} r={6} /><Sk w={157} h={40} r={6} /></div></div>
      <section className={l.card}>
        <ViewTabsSkeleton labels={['Todas', 'Aprobadas']} />
        <BarSkeleton placeholder="Buscar plantilla" filters={[]} />
        <TemplateTableSkeleton />
        <div className={l.foot}><SkText w={190} inline /></div>
      </section>
    </>
  )
}
