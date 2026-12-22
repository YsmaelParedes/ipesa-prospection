/**
 * Contactos mientras carga: las mismas pestañas, filtros y columnas de
 * app/(app)/contactos (en celular, un renglón por contacto igual que la real).
 */
import { Search } from 'lucide-react'
import { Loading, Sk, SkCircle, SkText, skRows, skWidth } from '@/components/Skeleton'
import { CONTACT_VIEWS } from '@/lib/contactList'
import { ContactsHead } from '@/app/(app)/contactos/ContactsTable'
import s from '@/app/(app)/contactos/contactos.module.css'

/** Solo la tabla: la página ya muestra sus pestañas y sus filtros. */
export function ContactsTableSkeleton({ rows = 10, selectable = false, owner = true }: { rows?: number; selectable?: boolean; /** Con la columna Responsable (tiendas que reparten clientes). */ owner?: boolean }) {
  return (
    <Loading label="Cargando contactos…">
      <table className={`${s.t} ${selectable ? s.manage : ''}`}>
        <ContactsHead owner={owner} check={selectable && <th className={s.check}><Sk w={16} h={16} r={4} /></th>} />
        <tbody>
          {skRows(rows, i => (
            <tr key={i}>
              {selectable && <td className={s.check}><Sk w={16} h={16} r={4} /></td>}
              <td className={s.colName}>
                <div className={s.who}>
                  <span className={s.ava} style={{ background: 'none' }}><SkCircle size={32} /></span>
                  <div className={s.whoText} style={{ flex: 1 }}>
                    <span className={s.name}><SkText w={skWidth(i, 1.4)} style={{ maxWidth: 190 }} /></span>
                    {i % 3 !== 2 && <span className={s.sub}><SkText w={skWidth(i + 4, 1.2)} style={{ maxWidth: 140 }} /></span>}
                  </div>
                </div>
              </td>
              <td className={s.colPhone}><SkText w={108} /></td>
              <td className={s.colSeg}><SkText w={skWidth(i + 2)} style={{ maxWidth: 96 }} /></td>
              <td className={s.colZone}><SkText w={skWidth(i + 5)} style={{ maxWidth: 80 }} /></td>
              <td className={s.colStage}><Sk w={skWidth(i + 3)} h={20} r={5} style={{ maxWidth: 78 }} /></td>
              <td className={s.colStep}><SkText w={skWidth(i + 1)} style={{ maxWidth: 120 }} /></td>
              <td className={s.colActs}>{owner && <span className={s.owner}><SkText w={skWidth(i + 4)} style={{ maxWidth: 96 }} /></span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Loading>
  )
}

/** La página completa (al entrar a Contactos, antes de que cargue la pantalla). */
export function ContactsPageSkeleton() {
  return (
    <>
      <div className={s.head}>
        <h2>Contactos</h2>
        <span className={s.headCount}><SkText w={80} inline /></span>
      </div>
      <section className={s.card}>
        <div className={`status-tabs ${s.tabs}`} aria-hidden="true">
          {CONTACT_VIEWS.map(v => (
            <span key={v.key} className={`status-tab ${v.key === 'todos' ? 'active' : ''}`}>{v.label}<Sk w={28} h={16} r={4} /></span>
          ))}
        </div>
        <div className={s.bar}>
          <label className={`list-search ${s.search}`}>
            <Search size={16} style={{ color: 'var(--muted)' }} />
            <input placeholder="Buscar en contactos" disabled aria-label="Buscar en contactos" />
          </label>
          <div className={s.filters} aria-hidden="true">
            {skRows(6, i => <Sk key={i} w={[104, 72, 86, 94, 118, 76][i]} h={32} r={6} />)}
          </div>
        </div>
        <ContactsTableSkeleton />
        <div className={s.foot}><SkText w={150} inline /></div>
      </section>
    </>
  )
}
