/**
 * Campañas mientras carga: el inicio (lista), cada paso del asistente y los
 * resultados, con las mismas clases que las pantallas reales.
 */
import { Loading, Sk, SkText, skRows, skWidth } from '@/components/Skeleton'
import { BarSkeleton, ViewTabsSkeleton } from '@/components/list/parts'
import { CAMPAIGN_VIEWS } from '@/lib/campaignGroups'
import { CampaignHead } from './CampaignTable'
import l from '@/components/list/list.module.css'
import s from './campanas.module.css'

export function CampaignTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Loading label="Cargando campañas…">
      <table className={`${l.t} ${l.two}`}>
        <CampaignHead />
        <tbody>
          {skRows(rows, i => (
            <tr key={i}>
              <td className={`${l.cMain} ${l.skMain}`}>
                <div className={l.who}>
                  <Sk w={32} h={32} r={6} className={l.ico} />
                  <div className={l.whoText} style={{ flex: 1 }}>
                    <span className={l.name}><SkText w={skWidth(i, 0.9)} style={{ maxWidth: 220 }} /></span>
                    <span className={l.sub}><SkText w={skWidth(i + 3, 0.7)} style={{ maxWidth: 160 }} /></span>
                  </div>
                </div>
              </td>
              <td className={l.cMeta}><SkText w={56} /></td>
              <td className={`${l.right} ${l.cSide}`}><SkText w={30} inline /></td>
              <td className={l.right}><SkText w={30} inline /></td>
              <td className={l.right}><SkText w={30} inline /></td>
              <td className={l.right}><SkText w={24} inline /></td>
              <td className={l.cTag}><Sk w={74} h={22} r={4} style={{ display: 'inline-block' }} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Loading>
  )
}

/** Toda la pantalla de inicio (al entrar a /campanas). */
export function CampaignsPageSkeleton() {
  return (
    <>
      <div className={l.head}><h2>Campañas</h2><div className={l.headTools}><Sk w={157} h={40} r={6} /></div></div>
      <p className={l.headNote}><SkText w={200} inline /></p>
      <section className={l.card}>
        <ViewTabsSkeleton labels={CAMPAIGN_VIEWS.map(v => v.label)} />
        <BarSkeleton placeholder="Buscar campaña" filters={[]} />
        <CampaignTableSkeleton />
        <div className={l.foot}><SkText w={190} inline /></div>
      </section>
    </>
  )
}

export function ResultSkeleton() {
  return (
    <Loading label="Cargando resultados…">
      <div className={s.rhead}>
        <Sk w={40} h={40} r={6} />
        <div style={{ flex: 1 }}>
          <h2><SkText w={220} /></h2>
          <p><SkText w={160} /></p>
        </div>
      </div>
      <div className={s.trio}>
        {['enviadas', 'leídas', 'respondieron'].map(l => <div key={l}><b><SkText w={64} /></b><span>{l}</span></div>)}
      </div>
      <div className={s.tabs}>
        {['Respondieron', 'Leyeron', 'Sin leer', 'No llegó'].map(l => <button key={l} type="button" disabled>{l}</button>)}
      </div>
      {skRows(6, i => (
        <div key={i} className={s.pr}>
          <div className={s.g}><b><SkText w={skWidth(i, 0.4)} /></b><small><SkText w={skWidth(i + 4, 0.6)} /></small></div>
        </div>
      ))}
    </Loading>
  )
}

/** El paso del asistente mientras llegan tus clientes y plantillas. */
export function WizardSkeleton({ step }: { step: number }) {
  if (step === 2) {
    return (
      <Loading label="Cargando plantillas…" className={`${s.wc} ${s.wide}`}>
        <h2 className={s.tt}>¿Qué plantilla?</h2>
        <p className={s.st}>Así le llega a tu cliente. Lo amarillo lo llenas en el siguiente paso.</p>
        <div className={s.tiles}>
          {skRows(3, i => (
            <div key={i} className={s.tile}>
              <span className={s.hd}><SkText w={skWidth(i, 0.6)} /></span>
              <span className={s.bx}><Sk h={120} r={8} style={{ background: 'var(--bubble-in)' }} /></span>
            </div>
          ))}
        </div>
      </Loading>
    )
  }
  if (step === 3) {
    return (
      <Loading label="Preparando el envío…" className={s.duo}>
        <div className={s.l}><Sk h={260} r={12} /></div>
        <div className={s.r}>
          <h2 className={s.tt}>Revisa y envía</h2>
          <div className={s.sm}>
            {['Para', 'Plantilla', 'Sale de'].map((k, i) => (
              <div key={k} className={s.sr}><span className={s.k}>{k}</span><span className={s.v}><SkText w={skWidth(i, 0.7)} /></span><span /></div>
            ))}
          </div>
          <Sk h={50} r={8} />
        </div>
      </Loading>
    )
  }
  return (
    <Loading label="Cargando tus clientes…" className={s.wc}>
      <h2 className={s.tt}>¿A quién se la mandas?</h2>
      <p className={s.st}>Filtra por zona, segmento y más. Puedes combinarlos.</p>
      <div className={s.fbar}>
        {['Zona', 'Segmento', 'Etapa', 'Vendedor', 'Canal'].map(l => <span key={l} className={s.fb}>{l}</span>)}
      </div>
      <div className={s.aud}>
        <div className={s.audTop}>
          <div className={s.g}>
            <p className={s.audN}><b><SkText w={72} /></b></p>
            <p className={s.audW}><SkText w={230} /></p>
          </div>
        </div>
        {skRows(2, i => (
          <div key={i} className={s.row}>
            <Sk w={20} h={20} r={4} />
            <span className={s.g}><SkText w={skWidth(i, 0.4)} /></span>
          </div>
        ))}
      </div>
    </Loading>
  )
}
