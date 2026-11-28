'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronLeft, Send } from 'lucide-react'
import { Bubble, Chat } from '@/components/WhatsAppBubble'
import { blanksOf } from '@/lib/campaignWizard'
import type { WhatsAppTemplateDef } from '@/lib/whatsappTemplates'
import { initials, useToast } from './shared'
import {
  CAMPAIGN_GROUPS, CAMPAIGN_REPLIES, CAMPAIGN_TEMPLATES, LEFT_TODAY, SAMPLE_NAME, SAMPLE_PHOTO, type CampaignGroupId,
} from './campaignSample'
import s from './demos.module.css'

/**
 * Demo de Campañas: los 3 pasos de la app (a quién, qué plantilla, enviar) y
 * los resultados. La burbuja es la misma de la app. Nada se envía.
 */

const STEPS = ['A quién', 'Plantilla', 'Enviar']
const fmt = (n: number) => n.toLocaleString('es-MX')
const people = (n: number) => `${fmt(n)} ${n === 1 ? 'persona' : 'personas'}`
const joinNames = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`

/** Los datos que cambian, ya llenos con su ejemplo (se pueden cambiar en el paso 3). */
const sampleValues = (t: WhatsAppTemplateDef) =>
  Object.fromEntries(blanksOf(t.bodyPreview, true).map(v => [v, t.examples?.[v] ?? '']))

export function CampaignDemo() {
  const [step, setStep] = useState(1) // 4 = enviada
  const [groups, setGroups] = useState<Set<CampaignGroupId>>(() => new Set(['pintor', 'constructora']))
  const [tplName, setTplName] = useState(CAMPAIGN_TEMPLATES[0].name)
  const [values, setValues] = useState<Record<number, string>>(() => sampleValues(CAMPAIGN_TEMPLATES[0]))
  const [missing, setMissing] = useState<Set<number>>(new Set())
  const [progress, setProgress] = useState(0)
  const { show, node } = useToast()

  const template = CAMPAIGN_TEMPLATES.find(t => t.name === tplName) ?? CAMPAIGN_TEMPLATES[0]
  const chosen = CAMPAIGN_GROUPS.filter(g => groups.has(g.id))
  const total = chosen.reduce((n, g) => n + g.count, 0)
  const today = Math.min(total, LEFT_TODAY)
  const later = total - today
  const all = chosen.length === CAMPAIGN_GROUPS.length
  const replies = useMemo(() => CAMPAIGN_REPLIES.filter(r => groups.has(r.group)).slice(0, 3), [groups])

  // Al enviar, la barra avanza y luego salen los resultados
  useEffect(() => {
    if (step !== 4) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setProgress(100); return }
    setProgress(0)
    const id = setInterval(() => setProgress(p => (p >= 100 ? 100 : p + 10)), 70)
    return () => clearInterval(id)
  }, [step])

  const toggle = (id: CampaignGroupId) => setGroups(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })
  const pickTemplate = (t: WhatsAppTemplateDef) => { setTplName(t.name); setValues(sampleValues(t)); setMissing(new Set()) }
  const send = () => {
    const empty = blanksOf(template.bodyPreview, true).filter(v => !values[v]?.trim())
    if (empty.length) { setMissing(new Set(empty)); show('Llena los datos en amarillo'); return }
    setStep(4)
  }
  const restart = () => { setStep(1); setProgress(0) }

  const photo = template.hasImageHeader ? { url: SAMPLE_PHOTO } : undefined
  const read = Math.round(today * 0.74)
  const replied = Math.max(replies.length, Math.round(today * 0.12))

  return (
    <div className={s.camp} data-demo="campaign">
      {node}
      {step <= 3 && (
        <>
          <div className={s.cHead}>
            <span className={s.cNames}>
              {STEPS.map((name, i) => <span key={name} aria-current={i + 1 === step ? 'step' : undefined}>{name}</span>)}
            </span>
            <span>Paso {step} de {STEPS.length}</span>
          </div>
          <div className={s.cTrack} aria-hidden="true"><b style={{ width: `${(step / STEPS.length) * 100}%` }} /></div>
        </>
      )}

      {step === 1 && (
        <>
          <h4 className={s.cTitle}>¿A quién se la mandas?</h4>
          <div className={s.card}>
            <button type="button" className={`${s.row} ${s.press}`} aria-pressed={all}
              onClick={() => setGroups(all ? new Set() : new Set(CAMPAIGN_GROUPS.map(g => g.id)))} data-demo-group="todos">
              <span className={s.cBox} aria-hidden="true">{all && <Check />}</span>
              <span className={s.rowMain}>Todos tus clientes</span>
              <span className={s.mono}>{fmt(CAMPAIGN_GROUPS.reduce((n, g) => n + g.count, 0))}</span>
            </button>
            {CAMPAIGN_GROUPS.map(g => (
              <button key={g.id} type="button" className={`${s.row} ${s.press}`} aria-pressed={groups.has(g.id)} onClick={() => toggle(g.id)} data-demo-group={g.id}>
                <span className={s.cBox} aria-hidden="true">{groups.has(g.id) && <Check />}</span>
                <span className={s.rowMain}>{g.label}</span>
                <span className={s.mono}>{fmt(g.count)}</span>
              </button>
            ))}
          </div>
          <p className={s.hint}>Solo cuentan quienes tienen WhatsApp: los fijos y quien pidió no recibir promociones no entran.</p>
          <div className={s.cNav}>
            <button type="button" className={`${s.primary} ${s.press}`} disabled={total === 0} onClick={() => setStep(2)} data-demo-next="">
              {total ? `Siguiente · ${people(total)}` : 'Elige al menos un grupo'}
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <h4 className={s.cTitle}>¿Qué plantilla?</h4>
          <div className={s.chips} role="group" aria-label="Plantilla">
            {CAMPAIGN_TEMPLATES.map(t => (
              <button key={t.name} type="button" aria-pressed={t.name === template.name}
                className={`${s.chip} ${s.press}`} onClick={() => pickTemplate(t)} data-demo-template={t.name}>{t.label}</button>
            ))}
          </div>
          <p className={s.hint}>Así le llega a {SAMPLE_NAME}, con su nombre:</p>
          <div className={s.cPreview}>
            <Chat store="Tu tienda"><Bubble template={template} mode="sample" personalize name={SAMPLE_NAME} image={photo} /></Chat>
          </div>
          <div className={s.cNav}>
            <button type="button" className={`${s.cBack} ${s.press}`} onClick={() => setStep(1)}><ChevronLeft aria-hidden="true" />Atrás</button>
            <button type="button" className={`${s.primary} ${s.press}`} onClick={() => setStep(3)} data-demo-next="">Siguiente</button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <h4 className={s.cTitle}>Revisa y envía</h4>
          <div className={s.cSum}>
            <span><strong>{joinNames(chosen.map(g => g.label))}</strong> · {people(total)}</span>
            {later > 0
              ? <span className={s.cLater}>Hoy salen {fmt(today)}: es lo que WhatsApp te deja escribir hoy. Las otras {fmt(later)} te esperan en Campañas.</span>
              : <span>Hoy salen todas.</span>}
          </div>
          <p className={s.hint}>Los datos en amarillo se escriben aquí mismo:</p>
          <div className={s.cPreview}>
            <Chat store="Tu tienda">
              <Bubble template={template} mode="fill" personalize name={SAMPLE_NAME} image={photo} values={values} missing={missing}
                onValue={(v, text) => setValues(prev => ({ ...prev, [v]: text }))} />
            </Chat>
          </div>
          <div className={s.cNav}>
            <button type="button" className={`${s.cBack} ${s.press}`} onClick={() => setStep(2)}><ChevronLeft aria-hidden="true" />Atrás</button>
            <button type="button" className={`${s.primary} ${s.press}`} onClick={send} data-demo-send=""><Send aria-hidden="true" />Enviar a {people(today)}</button>
          </div>
        </>
      )}

      {step === 4 && progress < 100 && (
        <div className={s.cSending} role="status">
          <h4 className={s.cTitle}>Enviando…</h4>
          <div className={s.progress}>
            <span>{fmt(Math.round((today * progress) / 100))} de {fmt(today)}</span>
            <span className={s.track}><b style={{ width: `${progress}%` }} /></span>
          </div>
        </div>
      )}

      {step === 4 && progress >= 100 && (
        <div aria-live="polite">
          <h4 className={s.cTitle}>Campaña enviada</h4>
          <p className={s.cMeta}>«{template.label}» · {joinNames(chosen.map(g => g.label))}</p>
          <div className={s.cStats}>
            <div className={s.cStat}><strong>{fmt(today)}</strong><small>Enviadas</small></div>
            <div className={s.cStat}><strong>{fmt(read)}</strong><small>Leyeron</small></div>
            <div className={s.cStat}><strong>{fmt(replied)}</strong><small>Respondieron</small></div>
          </div>
          <div className={s.label}>Lo que te contestaron</div>
          <div className={s.card}>
            {replies.map(r => (
              <div key={r.name} className={s.row}>
                <span className={s.av}>{initials(r.name)}</span>
                <span className={s.rowMain}>
                  {r.name}<small>{CAMPAIGN_GROUPS.find(g => g.id === r.group)?.label}</small>
                  <span className={s.cSaid}>{r.text}</span>
                </span>
              </div>
            ))}
          </div>
          {later > 0 && (
            <div className={s.cPending}>
              <div><strong>Faltan {people(later)} por recibir «{template.label}»</strong>Hoy llegaste al límite del día.</div>
              <button type="button" className={`${s.cSmall} ${s.press}`} onClick={() => show('Mañana salen con un toque desde Campañas')}>Enviar a los {fmt(later)}</button>
            </div>
          )}
          <div className={s.cNav}>
            <button type="button" className={`${s.cBack} ${s.press}`} onClick={restart} data-demo-restart="">Hacer otra campaña</button>
          </div>
          <p className={s.hint}>Es una demo: no se mandó ningún mensaje.</p>
        </div>
      )}
    </div>
  )
}
