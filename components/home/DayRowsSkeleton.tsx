import { Sk, SkText, skRows, skWidth } from '@/components/Skeleton'
import s from './home.module.css'

/** Los renglones de «Mi día» mientras llegan. */
export function DayRowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <ul className={s.items} aria-hidden="true">
      {skRows(rows, i => (
        <li key={i} className={s.item}>
          <Sk w={34} h={34} r={6} style={{ flexShrink: 0 }} />
          <span className={s.what}>
            <strong><SkText w={skWidth(i)} /></strong>
            <small><SkText w={skWidth(i + 3, 0.8)} /></small>
          </span>
          <Sk w={58} h={34} r={6} style={{ flexShrink: 0 }} />
        </li>
      ))}
    </ul>
  )
}
