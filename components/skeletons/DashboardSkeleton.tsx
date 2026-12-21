/**
 * Inicio mientras carga: los mismos bloques que app/(app)/page.tsx (los números
 * del mes, Mi día, la gráfica y la base de contactos). Los títulos fijos se ven
 * desde el principio; lo que depende de los datos va en gris.
 */
import { DayRowsSkeleton } from '@/components/home/DayRowsSkeleton'
import s from '@/components/home/home.module.css'
import { Loading, Sk, SkText, skRows, skWidth } from '@/components/Skeleton'
import { METRICS, METRIC_INFO, MONTHS_SHOWN } from '@/lib/monthlyNumbers'

/** Alturas variadas (en %) para que las columnas parezcan una gráfica. */
const HEIGHTS = [46, 54, 62, 58, 70, 64, 52, 66, 74, 82, 92, 78]

export function DashboardSkeleton() {
  return (
    <Loading label="Cargando el inicio…" className={s.home}>
      <div className={s.hello}>
        <div>
          <h2><SkText w={240} /></h2>
          <p><SkText w={210} /></p>
        </div>
        <div className={s.filters}><Sk w={194} h={40} r={6} /></div>
      </div>

      <div className={s.grid}>
        <div className={s.kpis}>
          {METRICS.map((m, k) => (
            <div key={m} className={`${s.card} ${s.kpi}`}>
              <span className={s.label}>{METRIC_INFO[m].label}</span>
              <span className={s.value}><SkText w={k ? 72 : 118} /></span>
              <span className={s.sub}><SkText w={skWidth(k, 0.9)} /></span>
              <span className={s.mini}>{HEIGHTS.map((h, i) => <Sk key={i} h={`${h}%`} />)}</span>
              <span className={s.versus}><SkText w="72%" /></span>
            </div>
          ))}
        </div>

        <div className={`${s.card} ${s.day}`}>
          <div className={s.dayHead}><h3>Mi día</h3><span className={s.note}><SkText w={86} inline /></span></div>
          <div className={s.kinds}>{skRows(3, i => <Sk key={i} h={60} r={8} />)}</div>
          <DayRowsSkeleton />
          <div className={s.foot}><Sk h={44} r={6} /></div>
        </div>

        <div className={`${s.card} ${s.chart}`}>
          <div className={s.chartHead}><h3>Ventas por mes</h3><span className={s.note}><SkText w={220} inline /></span></div>
          <div className={s.tabs}><Sk h={38} r={6} /></div>
          <div className={s.columns}>
            {skRows(MONTHS_SHOWN, i => (
              <div key={i} className={i < MONTHS_SHOWN - 6 ? `${s.column} ${s.far}` : s.column}>
                <span className={s.plot}><Sk w={24} h={`${HEIGHTS[i]}%`} r="4px 4px 0 0" /></span>
                <span className={s.month}><SkText w={22} /></span>
              </div>
            ))}
          </div>
        </div>

        <div className={`${s.card} ${s.base}`}>
          <div className={s.baseGrid}>
            <div className={s.total}>
              <h3>Base de contactos</h3>
              <span className={s.note}>por segmento, toda la tienda</span>
              <strong><SkText w={104} /></strong>
              <em><SkText w={136} /></em>
            </div>
            <ul className={s.segments}>
              {skRows(6, i => (
                <li key={i} className={s.segment}>
                  <span><SkText w={skWidth(i)} /></span>
                  <span><Sk w={`${92 - i * 14}%`} h={12} r="0 4px 4px 0" /></span>
                  <b><SkText w={30} style={{ marginLeft: 'auto' }} /></b>
                  <small><SkText w={26} style={{ marginLeft: 'auto' }} /></small>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </Loading>
  )
}
