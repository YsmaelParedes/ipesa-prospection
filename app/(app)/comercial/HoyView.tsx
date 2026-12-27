'use client'

import { useState } from 'react'
import Link from 'next/link'
import { DoneToday, type Metric } from './DoneToday'
import { NO_ANSWER_LIMIT, resultLabel, type CommercialContact, type ResultChoice } from '@/lib/commercial'
import { fmtPhone, normalizePhone, waMeLink } from '@/lib/phone'
import { dueWhen } from '@/lib/todayList'
import { ContactPanel, avatarColors } from './ContactPanel'
import { EmailButton } from './EmailButton'
import type { Kind } from './RegisterForm'
import { Filters, Ico, StatusChip, bizName, fmtDay, initials, money, whenOf, type ListContact, type TodayData } from './ui'
import s from './comercial.module.css'

/** amount: monto con el que se abre el registro (p. ej. «Ganada» trae el de la cotización). */
export type Opened = { id: string; kind?: Kind; result?: ResultChoice; amount?: number }
export type Sub = 'pend' | 'nuevos' | 'visita'
type Group = { key: string; title: string; color: string; items: ListContact[]; total?: number }

const TONE = { late: s.late, soon: s.soon, fresh: s.fresh, later: s.later }

/**
 * "Hoy" en tres partes: Pendientes (vencidos y de hoy), Nuevos (prospectos
 * que nadie ha trabajado: los tuyos y los sin asignar) y Para visita (sin
 * teléfono, igual). Con búsqueda, coincidencias en
 * toda la base. En computadora la ficha queda a la derecha con el registro
 * siempre visible; en celular se abre al picar Llamar o WhatsApp. Al guardar
 * se queda en el mismo cliente: el siguiente se elige a mano.
 */
export function HoyView({ data, wide, sub, zone, segment, query, readonly, storeName, loadingMore, moreFailed, onSub, onZone, onSegment, onQuery, onClear, onMore, onSaved, opened, onOpen }: {
  data: TodayData
  wide: boolean
  sub: Sub
  zone: string
  segment: string
  query: string
  readonly: boolean
  /** Va en el asunto de los correos. */
  storeName?: string
  loadingMore: boolean
  moreFailed: boolean
  onSub: (s: Sub) => void
  onZone: (z: string) => void
  onSegment: (s: string) => void
  onQuery: (q: string) => void
  onClear: () => void
  onMore: (which: 'fresh' | 'visit') => void
  onSaved: (c: CommercialContact, what?: string) => void
  opened: Opened | null
  onOpen: (o: Opened | null) => void
}) {
  const { today, goals, counts } = data
  const [done, setDone] = useState<Metric | null>(null)
  // Registrados desde esta lista: se quedan en gris arriba de su grupo (computadora) para ver lo que llevas
  const [marked, setMarked] = useState<{ snap: ListContact; group: string; label: string }[]>([])
  const searching = data.found !== null && query.trim() !== ''
  const pending = data.dueTotal

  // Nuevos y Para visita: arriba los tuyos (los diste de alta y nadie los ha trabajado), luego los demás
  const split = (key: string, items: ListContact[], mineTotal: number, total: number, title: string, color: string): Group[] => [
    { key: `${key}-mine`, title: 'Tuyos · aún sin trabajar', color: 'var(--success)', items: items.filter(c => c.owner_id === data.uid), total: mineTotal },
    { key, title, color, items: items.filter(c => c.owner_id !== data.uid), total: total - mineTotal },
  ]
  const groups: Group[] = searching
    ? [{ key: 'found', title: 'Resultados en toda la base', color: 'var(--ink-3)', items: data.found ?? [] }]
    : sub === 'pend'
      ? [
          { key: 'late', title: 'Vencidos', color: 'var(--brand-ink)', items: data.due.filter(c => dueWhen(c.next_action_at ?? '', today) === 'late') },
          { key: 'today', title: 'Para hoy', color: 'var(--warning-fill)', items: data.due.filter(c => dueWhen(c.next_action_at ?? '', today) === 'today') },
        ]
      : sub === 'nuevos'
        ? split('fresh', data.fresh, data.freshMineTotal, data.freshTotal, 'Sin asignar · el primero que registra se lo queda', 'var(--c-cyan-ink)')
        : split('visit', data.visit, data.visitMineTotal, data.visitTotal, 'Sin teléfono · para visitar en persona', 'var(--ink-3)')
  const markedIds = new Set(marked.map(m => m.snap.id))
  const shown: Group[] = wide
    ? groups.map(g => ({ ...g, items: [...marked.filter(m => m.group === g.key).map(m => m.snap), ...g.items.filter(c => !markedIds.has(c.id))] }))
    : groups
  const all = shown.flatMap(g => g.items)
  const firstOpen = all.find(c => !markedIds.has(c.id))

  function markDone(c: CommercialContact) {
    const g = shown.find(x => x.items.some(i => i.id === c.id))
    const snap = all.find(i => i.id === c.id)
    if (!g || !snap) return
    setMarked(m => [...m.filter(x => x.snap.id !== c.id), { snap, group: g.key, label: resultLabel(c.last_result) || 'Registrado' }])
  }

  // En computadora siempre hay alguien abierto: el elegido o el primero de la lista. Al empezar a trabajar
  // con el primero queda elegido (onWork): si la lista cambia, no se va a otro cliente a media nota o llamada
  const selected = opened ?? (wide && firstOpen ? { id: firstOpen.id } : null)
  const selectedContact = selected ? all.find(c => c.id === selected.id) : undefined
  const callsPct = goals.calls ? Math.min(100, Math.round(counts.calls / goals.calls * 100)) : 0

  // Cada medida se puede tocar para ver con quién fue
  const strip = (
    <div className={`${s.elev} ${s.strip}`} data-tour="strip">
      <button type="button" className={`${s.bigbar} ${s.stripBtn}`} onClick={() => setDone('calls')} aria-label={`Ver las ${counts.calls} llamadas de hoy`}>
        <span className={s.progressRow}>
          <span>Llamadas de hoy</span>
          <span><b className={s.num}>{counts.calls}</b> <span className={s.num} style={{ color: 'var(--muted)' }}>/ {goals.calls}</span></span>
        </span>
        <span className={s.bar} role="progressbar" aria-valuemin={0} aria-valuemax={goals.calls} aria-valuenow={counts.calls} aria-label="Llamadas de hoy">
          <span style={{ width: `${callsPct}%` }} />
        </span>
      </button>
      <div className={s.stats}>
        {([['effective', 'Efectivos'], ['quotes', 'Cotiz.'], ['followups', 'Seguim.'], ['sales', 'Ventas']] as const).map(([k, label]) => (
          <button key={k} type="button" className={`${s.stat} ${s.press}`} onClick={() => setDone(k)}><b className={s.num}>{counts[k]}<small>/{goals[k]}</small></b>{label}</button>
        ))}
      </div>
      {done && (
        <DoneToday today={today} uid={data.uid} initial={done} onClose={() => setDone(null)}
          onOpen={id => { setDone(null); onOpen({ id }) }} />
      )}
    </div>
  )

  const SUBS: [Sub, string, string, number][] = [
    ['pend', 'Pendientes', 'var(--brand)', pending],
    ['nuevos', 'Nuevos', 'var(--c-cyan-ink)', data.freshTotal],
    ['visita', 'Para visita', 'var(--ink-3)', data.visitTotal],
  ]
  const subTabs = (
    <div className={s.subTabs} role="group" aria-label="Qué ver" data-tour="subs">
      {SUBS.map(([key, label, color, n]) => (
        <button key={key} type="button" className={`${s.subTab} ${s.press}`} aria-pressed={!searching && sub === key}
          onClick={() => { onSub(key); onOpen(null); if (searching) onQuery('') }}>
          <span className={s.dot} style={{ background: color }} />{label} <small className={s.num}>{n.toLocaleString('es-MX')}</small>
        </button>
      ))}
    </div>
  )

  const filters = (
    <div data-tour="filters"><Filters zones={data.zones} segments={data.segments ?? []} zone={zone} segment={segment} onZone={onZone} onSegment={onSegment}
      query={query} onQuery={onQuery} placeholder="Buscar en toda la base: negocio o teléfono"
      active={!!(zone || segment || query)} onClear={onClear} /></div>
  )

  // De a 30; con más de 300, se acota con la zona, el segmento o la búsqueda
  const more = (which: 'fresh' | 'visit', shown: number, total: number) => shown < total && (shown >= 300 ? (
    <p className={s.loadMore}>Elige una zona o un segmento, o busca, para ver otros.</p>
  ) : (
    <button className={`${s.loadMore} ${s.press}`} onClick={() => onMore(which)} disabled={loadingMore}>
      {loadingMore ? 'Cargando…' : moreFailed ? 'Reintentar' : `Ver más (${(total - shown).toLocaleString('es-MX')} más)`}
    </button>
  ))
  const moreButton = searching ? null
    : sub === 'nuevos' ? more('fresh', data.fresh.length, data.freshTotal)
    : sub === 'visita' ? more('visit', data.visit.length, data.visitTotal)
    : <>
        {/* La lista trae los 500 más urgentes; el aviso dice cuántos hay en total */}
        {data.due.length < data.dueTotal && (
          <p className={s.loadMore}>Se muestran los {data.due.length.toLocaleString('es-MX')} más urgentes de {data.dueTotal.toLocaleString('es-MX')}. Al resolverlos aparecen los demás.</p>
        )}
        <Link href="/recordatorios" className={`${s.loadMore} ${s.press}`} style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>Ver los próximos días en la Agenda →</Link>
      </>

  const filtered = !!(zone || segment)
  const empty = !all.length && (
    <div className={s.emptyList}>
      {searching ? 'Nadie coincide con la búsqueda en tu base.'
        : filtered ? 'Nada coincide con el filtro.'
        : sub === 'pend' ? <>No tienes pendientes para hoy.{data.freshTotal > 0 && <> <button type="button" className={s.clear} onClick={() => onSub('nuevos')}>Sigue con Nuevos</button></>}</>
        : sub === 'nuevos' ? <>Ya no quedan prospectos por trabajar. ¡Buen trabajo!{pending > 0 && <> <button type="button" className={s.clear} onClick={() => onSub('pend')}>Sigue con Pendientes</button></>}</>
        : 'No hay contactos sin teléfono por visitar.'}
    </div>
  )

  // «Tuyo» solo en Nuevos y Para visita, donde se mezcla con los sin asignar
  const ownerTag = (c: ListContact) => !c.owner_id ? 'Sin asignar'
    : c.owner_id === data.uid ? (sub !== 'pend' && !searching ? 'Tuyo' : null)
    : `De ${c.owner_name || 'otra persona'}`
  const tags = (c: ListContact) => (
    <span className={s.tags}>
      <StatusChip value={c.commercial_status} />
      {c.quote_amount ? <span className={s.tag}>{money(c.quote_amount)}</span> : null}
      {ownerTag(c) && <span className={s.tag}>{ownerTag(c)}</span>}
      {c.no_answer_streak >= NO_ANSWER_LIMIT && <span className={`${s.tag} ${s.tagWarn}`}>No contesta · {c.no_answer_streak}</span>}
    </span>
  )
  const nextText = (c: ListContact) => [c.next_action, c.last_note && `«${c.last_note}»`].filter(Boolean).join(' · ')
  const subline = (c: ListContact) => [c.segment, c.zone].filter(Boolean).join(' · ')
  const count = (g: Group) => g.total !== undefined ? `${g.items.length} de ${g.total.toLocaleString('es-MX')}` : g.items.length

  if (wide) {
    // Al registrar en la ficha se pasa al siguiente de la lista (en el orden de los filtros)
    const at = selected ? all.findIndex(c => c.id === selected.id) : -1
    const next = at >= 0 ? all[at + 1] : undefined
    // En el renglón solo lo que el grupo no dice ya: el avance si se mezclan, monto, de quién es y si no contesta
    const mixed = searching || sub === 'pend'
    const rowTags = (c: ListContact) => {
      const owner = c.owner_id && c.owner_id !== data.uid ? `De ${c.owner_name || 'otra persona'}` : mixed && !c.owner_id ? 'Sin asignar' : null
      const show = mixed || !!c.quote_amount || !!owner || c.no_answer_streak >= NO_ANSWER_LIMIT
      return show && (
        <span className={s.tags}>
          {mixed && <StatusChip value={c.commercial_status} />}
          {c.quote_amount ? <span className={s.tag}>{money(c.quote_amount)}</span> : null}
          {owner && <span className={s.tag}>{owner}</span>}
          {c.no_answer_streak >= NO_ANSWER_LIMIT && <span className={`${s.tag} ${s.tagWarn}`}>No contesta · {c.no_answer_streak}</span>}
        </span>
      )
    }
    return (
      <>
        <div className={s.dayBar}>
          {subTabs}
          <div className={`${s.elev} ${s.dayStats}`} data-tour="strip">
            <button type="button" className={`${s.dayCalls} ${s.press}`} onClick={() => setDone('calls')} aria-label={`Ver las ${counts.calls} llamadas de hoy`}>
              <span>Llamadas</span>
              <span className={s.bar} role="progressbar" aria-valuemin={0} aria-valuemax={goals.calls} aria-valuenow={counts.calls} aria-label="Llamadas de hoy">
                <span style={{ width: `${callsPct}%` }} />
              </span>
              <span><b className={s.num}>{counts.calls}</b> <span className={s.num} style={{ color: 'var(--muted)' }}>/ {goals.calls}</span></span>
            </button>
            {([['effective', 'Efectivos'], ['quotes', 'Cotiz.'], ['followups', 'Seguim.'], ['sales', 'Ventas']] as const).map(([k, label]) => (
              <button key={k} type="button" className={`${s.dayStat} ${s.press}`} onClick={() => setDone(k)}>
                <b className={s.num}>{counts[k]}</b><small className={s.num}>/{goals[k]}</small> {label}
              </button>
            ))}
            {done && (
              <DoneToday today={today} uid={data.uid} initial={done} onClose={() => setDone(null)}
                onOpen={id => { setDone(null); onOpen({ id }) }} />
            )}
          </div>
        </div>
        <div className={s.todayGrid}>
          {/* Sin nadie que abrir (lista vacía), la lista ocupa todo el ancho */}
          <div className={`${s.elev} ${s.listCard}`} style={selected ? undefined : { gridColumn: '1 / -1' }}>
            <div className={s.listFilters}>{filters}</div>
            {shown.map(g => g.items.length > 0 && (
              <div key={g.key}>
                <div className={s.groupHead}>
                  <span className={s.dot} style={{ background: g.color }} />{g.title}
                  <span className={`${s.count} ${s.num}`}>{count(g)}</span>
                </div>
                {g.items.map(c => {
                  const when = whenOf(c, today)
                  const [bg, fg] = avatarColors(c.commercial_status)
                  const note = nextText(c)
                  const mark = markedIds.has(c.id) ? marked.find(m => m.snap.id === c.id) : undefined
                  return (
                    <div key={c.id} role="button" tabIndex={0} className={`${s.row} ${mark ? s.rowDone : ''}`} aria-current={selected?.id === c.id} data-tour-row={c.id}
                      onClick={() => onOpen({ id: c.id })} onKeyDown={e => { if (e.key === 'Enter') onOpen({ id: c.id }) }}>
                      <span className={s.avatar} style={{ background: bg, color: fg }} aria-hidden="true">{initials(bizName(c))}</span>
                      <span style={{ minWidth: 0 }}>
                        <span className={s.name}>{bizName(c)}</span>
                        <span className={s.meta}>{mark ? `Registrado: ${mark.label}` : subline(c) || fmtPhone(c.phone)}</span>
                        {!mark && rowTags(c)}
                        {!mark && note && <span className={s.rowNote}>{note}</span>}
                      </span>
                      {mark
                        ? <span className={`${s.when} ${s.doneWhen}`}>Hecho</span>
                        : <span className={`${s.when} ${TONE[when.tone]}`}>{when.label}</span>}
                    </div>
                  )
                })}
              </div>
            ))}
            {empty}
            {moreButton}
          </div>
          {selected && (
            <ContactPanel key={`${selected.id}-${selected.kind ?? ''}`} contactId={selected.id} initial={selectedContact} from="hoy"
              variant="pane" readonly={readonly} storeName={storeName}
              kind={selected.kind} result={selected.result} amount={selected.amount}
              nextName={next ? bizName(next) : undefined} onNext={next ? () => onOpen({ id: next.id }) : undefined} onRegistered={markDone}
              onWork={() => { if (!opened) onOpen({ id: selected.id }) }}
              onSaved={(c, what) => { onSaved(c, what); onOpen({ id: c.id }) }} />
          )}
        </div>
      </>
    )
  }

  // ── Celular: tarjetas ──
  return (
    <>
      {strip}
      {subTabs}
      {filters}
      <div className={s.cards}>
        {groups.map(g => g.items.length > 0 && (
          <div key={g.key}>
            <div className={s.cardGroup}>
              <span className={s.dot} style={{ background: g.color }} />{g.title}
              <span className={`${s.count} ${s.num}`}>{count(g)}</span>
            </div>
            <div className={s.cards}>
              {g.items.map(c => {
                const when = whenOf(c, today)
                const [bg, fg] = avatarColors(c.commercial_status)
                const phone = normalizePhone(c.phone)
                return (
                  <article key={c.id} className={`${s.elev} ${s.card} ${g.key === 'late' ? s.cardDue : ''}`} data-tour-row={c.id}>
                    <button className={s.cardTop} onClick={() => onOpen({ id: c.id })}>
                      <span className={s.avatar} style={{ background: bg, color: fg }} aria-hidden="true">{initials(bizName(c))}</span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span className={s.name}>{bizName(c)}</span>
                        <span className={s.meta}>{subline(c) || fmtPhone(c.phone)}</span>
                        <span style={{ display: 'block', marginTop: 6 }}>{tags(c)}</span>
                      </span>
                      <span className={`${s.when} ${TONE[when.tone]}`}>{when.label}</span>
                    </button>
                    {nextText(c) && (
                      <p className={s.cardNote}><b>Próximo:</b> {nextText(c)}{c.next_action_at && c.next_action_at !== today ? ` · ${fmtDay(c.next_action_at)}` : ''}</p>
                    )}
                    {!readonly && (
                      <div className={s.actions}>
                        {phone && <a href={`tel:${phone}`} className={`${s.act} ${s.actCall} ${s.press}`} onClick={() => onOpen({ id: c.id, kind: 'llamada' })}><Ico.phone /> Llamar</a>}
                        {phone.length === 10 && c.line_type !== 'fijo' && (
                          <a href={waMeLink(phone)} target="_blank" rel="noopener noreferrer" className={`${s.act} ${s.actWa} ${s.press}`} onClick={() => onOpen({ id: c.id, kind: 'whatsapp' })}><Ico.chat /> WhatsApp</a>
                        )}
                        <EmailButton email={c.email} store={storeName} client={bizName(c)}
                          className={`${s.act} ${s.actMail} ${s.press}`} onOpen={() => onOpen({ id: c.id, kind: 'correo' })}><Ico.mail /> Correo</EmailButton>
                        <button className={`${s.act} ${s.actMore} ${s.press}`} aria-label={`Registrar visita a ${bizName(c)}`} onClick={() => onOpen({ id: c.id, kind: 'visita' })}><Ico.pin /></button>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          </div>
        ))}
        {empty && <div className={s.elev}>{empty}</div>}
        {moreButton && <div className={s.elev}>{moreButton}</div>}
      </div>
      {opened && (
        <ContactPanel key={`${opened.id}-${opened.kind ?? ''}`} contactId={opened.id} initial={all.find(c => c.id === opened.id)} from="hoy"
          variant="overlay" readonly={readonly} storeName={storeName} kind={opened.kind} result={opened.result} amount={opened.amount}
          onSaved={(c, what) => { onSaved(c, what); onOpen(null) }} onClose={() => onOpen(null)} />
      )}
    </>
  )
}
