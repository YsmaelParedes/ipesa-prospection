/**
 * Contactos mientras carga: las mismas pestañas, filtros y columnas de
 * app/(app)/contactos (en celular, un renglón por contacto igual que la real).
 */
import { Search } from 'lucide-react'
import { Loading, Sk, SkCircle, SkText, skRows, skWidth } from '@/components/Skeleton'
import { ContactsHead } from '@/app/(app)/contactos/ContactsTable'
import s from '@/app/(app)/contactos/contactos.module.css'

/** Solo la tabla: la página ya muestra sus pestañas y sus filtros. */
export function ContactsTableSkeleton({ rows = 10, selectable = false }: { rows?: number; selectable?: boolean }) {
  return (
    <Loading label="Cargando contactos…">
      <table className={`${s.t} ${selectable ? s.manage : ''}`}>
        <ContactsHead check={selectable && <th className={s.check}><Sk w={16} h={16} r={4} /></th>} />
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
                    <span className={`${s.phone} ${s.subPhone}`}><SkText w={110} /></span>
                  </div>
                </div>
              </td>
              <td className={s.colPhone}><SkText w={108} /></td>
              <td className={s.colSeg}><SkText w={skWidth(i + 2)} style={{ maxWidth: 96 }} /></td>
              <td className={s.colZone}><SkText w={skWidth(i + 5)} style={{ maxWidth: 80 }} /></td>
              <td className={`${s.colStage} ${s.isPlain}`}><Sk w={skWidth(i + 3)} h={20} r={5} style={{ maxWidth: 78 }} /></td>
              <td className={`${s.colStep} ${s.isPlain}`}><SkText w={skWidth(i + 1)} style={{ maxWidth: 120 }} /></td>
              <td className={s.colActs} />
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
      <div className={s.tabsRow}>
        <div className={`status-tabs ${s.tabs}`} aria-hidden="true">
          {['Todos', 'Con WhatsApp', 'Fijo', 'Sin verificar', 'Sin teléfono'].map((label, i) => (
            <span key={label} className={`status-tab ${i === 0 ? 'active' : ''}`}>{label}<Sk w={28} h={16} r={4} /></span>
          ))}
        </div>
      </div>
      <section className={s.card}>
        <div className={s.bar}>
          <label className={`list-search ${s.search}`}>
            <Search size={16} style={{ color: 'var(--muted)' }} />
            <input placeholder="Nombre, teléfono o empresa" disabled aria-label="Buscar en la lista" />
          </label>
          <div className={s.filters} aria-hidden="true">
            {skRows(4, i => <Sk key={i} w={[96, 70, 84, 76][i]} h={32} r={6} />)}
          </div>
        </div>
        <ContactsTableSkeleton />
      </section>
    </>
  )
}
