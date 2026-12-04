/**
 * Fórmulas mientras carga: las tarjetas del abanico de app/(app)/formulas/page.tsx
 * (código de la tarjeta y su tira de tonos) y la página completa.
 */
import { Search } from 'lucide-react'
import { Loading, Sk, SkText, skRows } from '@/components/Skeleton'

/** Tarjetas del abanico (izquierda). */
export function FormulaCardsSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <Loading label="Cargando colores…" className="formulas-cards-sk">
      {skRows(cards, i => (
        <div key={i} className="formulas-family">
          <div className="formulas-family-head">
            <h3 style={{ width: 64 }}><SkText w="100%" /></h3>
            <span style={{ width: 52 }}><SkText w="100%" /></span>
          </div>
          <Sk h="var(--formulas-chip-h)" r={8} />
        </div>
      ))}
    </Loading>
  )
}

/** La página completa (al entrar, antes de que cargue la pantalla). */
export function FormulasPageSkeleton() {
  return (
    <>
      <div className="section-head">
        <h2>Fórmulas</h2>
      </div>
      <div className="formulas-toolbar">
        <div className="formulas-catalog"><Sk h={44} r={6} /></div>
        <div className="formulas-search">
          <Search size={18} strokeWidth={2} aria-hidden="true" style={{ color: 'var(--muted)', flexShrink: 0 }} />
          <input placeholder="Código, tarjeta o nombre, ej. N185" aria-label="Buscar color" disabled />
        </div>
        <span className="formulas-meta"><SkText w={96} inline /></span>
      </div>
      <div className="formulas-grid">
        <section className="formulas-cards" aria-label="Tarjetas del abanico">
          <FormulaCardsSkeleton />
        </section>
        <div className="formulas-side is-empty">
          <aside className="panel formulas-detail" aria-label="Fórmula del color">
            <div className="formulas-detail-empty">Elige un tono de una tarjeta para ver su fórmula en mL.</div>
          </aside>
        </div>
      </div>
    </>
  )
}
