'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, Clock, Plus, X } from 'lucide-react'
import { SiWhatsapp } from '@icons-pack/react-simple-icons'
import { apiFetch } from '@/lib/apiClient'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { LoadFailed } from '@/components/LoadFailed'
import { PageCount } from '@/components/PageCount'
import { SkText } from '@/components/Skeleton'
import { PageTools } from '@/components/list/PageTools'
import { ListFoot, ListSearch, OrderPicker, ViewTabs } from '@/components/list/parts'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useWhatsAppCampaignQuota } from '@/components/WhatsAppCampaignQuota'
import type { CampaignSummary } from '@/lib/campaignKinds'
import type { CampaignPending } from '@/lib/campaignPending'
import { templateTitle } from '@/lib/campaignWizard'
import { CAMPAIGN_ORDERS, CAMPAIGN_VIEWS, bundleCampaigns, leftToSend, sortBundles, type CampaignBundle, type CampaignView } from '@/lib/campaignGroups'
import type { WizardStart } from './Wizard'
import { CampaignTable } from './CampaignTable'
import { onDay } from './when'
import { CampaignTableSkeleton } from './Skeletons'
import l from '@/components/list/list.module.css'
import s from './campanas.module.css'

type Status = {
  config: { connected: boolean }
  health: { qualityRating?: string; canSendMessage?: string; healthNotes?: string[] } | null
}

const fmt = (n: number) => n.toLocaleString('es-MX')
const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/**
 * Inicio de Campañas: las enviadas en los últimos 90 días (al tocar una, sus
 * resultados), lo que quedó pendiente y, junto al título, cuántas personas
 * caben hoy.
 */
export function CampaignHome({ onStart, hrefOf, onOpen }: { onStart: (start: WizardStart) => void; hrefOf: (bundle: CampaignBundle) => string; onOpen: (bundle: CampaignBundle) => void }) {
  const [view, setView] = useState<CampaignView>('todas')
  const [q, setQ] = useState('')
  const [order, setOrder] = useState('recientes')
  const history = useCachedQuery<{ campaigns: CampaignSummary[] }>('/api/whatsapp/campaigns/history?days=90')
  const pendingQ = useCachedQuery<{ pending: CampaignPending[] }>('/api/whatsapp/campaigns/pending')
  const status = useCachedQuery<Status>('/api/whatsapp/status').data
  const { quota } = useWhatsAppCampaignQuota()
  const [discard, setDiscard] = useState<CampaignPending | null>(null)
  const [discarding, setDiscarding] = useState(false)
  const [discardError, setDiscardError] = useState('')

  // Un envío desde el chat (una sola persona) no es una campaña. Los envíos de la
  // misma plantilla en el mismo día (uno por segmento, por ejemplo) se ven juntos.
  const campaigns = useMemo(() => bundleCampaigns((history.data?.campaigns ?? []).filter(c => c.total > 1 || c.label)), [history.data])
  const pending = pendingQ.data?.pending ?? []
  const notConnected = status ? !status.config.connected : false
  const blocked = status?.health?.canSendMessage === 'BLOCKED' || quota?.canSendMessage === 'BLOCKED'
  const notes = status?.health?.healthNotes ?? []
  const lowQuality = status?.health?.qualityRating === 'RED'
  // Meta limita el número por otra razón (p. ej. aún no aprueba su nombre visible)
  const limited = status?.health?.canSendMessage === 'LIMITED' && notes.length > 0
  const canStart = !notConnected && !blocked

  const doDiscard = async () => {
    if (!discard) return
    setDiscarding(true); setDiscardError('')
    try {
      const r = await apiFetch(`/api/whatsapp/campaigns/pending?campaignId=${discard.campaignId}`, { method: 'DELETE' })
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error)
      setDiscard(null)
    } catch (e) {
      setDiscardError((e as Error).message || 'No se pudo descartar. Intenta de nuevo.')
    } finally {
      setDiscarding(false)
    }
  }

  const newButton = (
    <button type="button" className={`btn btn-primary ${s.press}`} disabled={!canStart} onClick={() => onStart({ kind: 'new' })}>
      <Plus aria-hidden="true" /> Nueva campaña
    </button>
  )

  let banner: React.ReactNode = null
  if (notConnected) {
    banner = (
      <div className={s.banner}><Clock aria-hidden="true" /><div className={s.g}>
        <b>Falta conectar el WhatsApp de tu tienda</b>
        <span>En cuanto quede conectado podrás enviar campañas.</span>
      </div></div>
    )
  } else if (blocked) {
    banner = (
      <div className={`${s.banner} ${s.bad}`} role="alert"><AlertTriangle aria-hidden="true" /><div className={s.g}>
        <b>WhatsApp detuvo los envíos de tu número</b>
        <span>{notes.length ? notes.join(' ') : 'Revisa los avisos en el administrador de WhatsApp. Cuando se resuelva, podrás enviar.'}</span>
      </div></div>
    )
  } else if (pending.length) {
    // Cada campaña con personas pendientes, la más reciente primero
    banner = <>{pending.map(p => {
      const n = p.contactIds.length
      return (
        <div key={p.campaignId} className={s.banner}>
          <div className={s.g}>
            <b>{n === 1 ? 'Falta 1 persona' : `Faltan ${fmt(n)} personas`} por recibir «{templateTitle(p.template)}»</b>
            <span>{[p.label, `quedaron pendientes ${onDay(p.createdAt)}`].filter(Boolean).join(' · ').replace(/^./, c => c.toUpperCase())}.</span>
          </div>
          <button type="button" className={`btn btn-ghost ${s.press}`} onClick={() => onStart({ kind: 'pending', pending: p })}>{n === 1 ? 'Enviar a 1' : `Enviar a los ${fmt(n)}`}</button>
          <button type="button" className={s.x} aria-label="Descartar lo pendiente" title="Descartar" onClick={() => { setDiscardError(''); setDiscard(p) }}><X aria-hidden="true" /></button>
        </div>
      )
    })}</>
  } else if (lowQuality) {
    banner = (
      <div className={`${s.banner} ${s.warn}`}><AlertTriangle aria-hidden="true" /><div className={s.g}>
        <b>WhatsApp avisa que la calidad de tu número es baja</b>
        <span>Algunos clientes bloquearon o reportaron tus mensajes. Envía solo a quien aceptó recibirlos; si sigue así, WhatsApp puede pausar tus plantillas.</span>
      </div></div>
    )
  } else if (limited) {
    banner = (
      <div className={`${s.banner} ${s.warn}`}><AlertTriangle aria-hidden="true" /><div className={s.g}>
        <b>WhatsApp limita tu número por ahora</b>
        <span>{notes.join(' ')}</span>
      </div></div>
    )
  }

  const loading = history.loading
  const empty = !loading && !history.error && !campaigns.length && !pending.length
  const left = (c: CampaignBundle) => leftToSend(c, pending)
  const inView = (c: CampaignBundle, v: CampaignView) => v === 'todas' || (v === 'pendientes') === left(c) > 0
  const term = plain(q.trim())
  const shown = sortBundles(campaigns.filter(c => inView(c, view) && (!term || plain([templateTitle(c.template), ...c.labels].join(' ')).includes(term))), order)
  // Junto al título: cuántas personas caben hoy (Meta pone el límite)
  const quotaText = !canStart || empty ? '' : !quota ? null
    : quota.remaining === null ? '' : `Hoy puedes escribirle a ${quota.remaining === 1 ? '1 persona' : `${fmt(quota.remaining)} personas`}`

  if (empty) {
    return (
      <>
        <div className={l.head}><h2>Campañas</h2></div>
        {banner}
        <div className={s.zero}>
          <span className={s.wi}><SiWhatsapp aria-hidden="true" /></span>
          <h3>Un mismo mensaje para muchos clientes</h3>
          <p>Elige a quién, elige la plantilla y envía. Nada sale hasta que lo confirmes.</p>
          {newButton}
        </div>
      </>
    )
  }

  return (
    <>
      <PageCount>{quotaText ?? <SkText w={200} inline />}</PageCount>
      <PageTools>{newButton}</PageTools>
      <div className={l.head}>
        <h2>Campañas</h2>
        <div className={l.headTools}>{newButton}</div>
      </div>
      {quotaText !== '' && <p className={l.headNote}>{quotaText ?? <SkText w={200} inline />}</p>}

      <section className={l.card} aria-label="Lista de campañas">
        <ViewTabs value={view} onChange={setView} views={CAMPAIGN_VIEWS.map(v => ({
          ...v, count: history.data && !pendingQ.loading ? campaigns.filter(c => inView(c, v.key)).length : history.error ? null : undefined,
        }))} />
        <div className={l.bar}>
          <ListSearch value={q} onChange={setQ} placeholder="Buscar campaña" />
          <OrderPicker value={order} onChange={setOrder} options={CAMPAIGN_ORDERS} />
        </div>
        {banner && <div className={l.notices}>{banner}</div>}

        {loading ? (
          <CampaignTableSkeleton />
        ) : !history.data ? (
          <LoadFailed message={history.error?.message || 'No se pudieron cargar tus campañas'} onRetry={history.reload} />
        ) : !shown.length ? (
          <div className="empty-state">
            {term ? <>Ninguna campaña coincide. <button type="button" className="link-btn" onClick={() => setQ('')}>Quitar la búsqueda</button></>
              : view === 'pendientes' ? 'No le falta nadie a ninguna campaña.' : 'Aún no hay campañas en los últimos 90 días.'}
          </div>
        ) : (
          <CampaignTable list={shown} left={left} hrefOf={hrefOf} onOpen={onOpen} />
        )}
        {shown.length > 0 && <ListFoot shown={shown.length} total={campaigns.length} note="Últimos 90 días" />}
      </section>

      <ConfirmDialog open={!!discard} title="¿Descartar lo pendiente?" confirmLabel="Descartar" busyLabel="Descartando…" busy={discarding}
        error={discardError} onConfirm={() => void doDiscard()} onCancel={() => setDiscard(null)}>
        {discard && `${discard.contactIds.length === 1 ? 'A esa persona' : `A esas ${fmt(discard.contactIds.length)} personas`} ya no se les enviará «${templateTitle(discard.template)}».`}
      </ConfirmDialog>
    </>
  )
}
