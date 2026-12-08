'use client'

/**
 * Configuración de Correo: General (deshacer el envío, firma, pestañas,
 * atajos y avisos), Respuesta automática, Etiquetas o Categorías, y la
 * cuenta conectada (desconectar).
 */
import { useEffect, useState } from 'react'
import { Plane, Settings, Unplug } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Loading, SkText } from '@/components/Skeleton'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { createLabel, disconnectMail, saveAutoReply, updateSettings } from '@/lib/mail/client'
import { PROVIDER_LABEL, type MailAccess } from '@/lib/mailAccess'
import { TABS, TAB_LABEL, UNDO_SECONDS, type AutoReply, type MailAccountInfo, type MailLabel, type MailTab } from '@/lib/mail/types'
import { LabelChip } from './parts'
import { SHORTCUTS } from './shortcuts'
import type { Mailbox } from './useMailbox'
import s from './correo.module.css'

const SECTIONS = [
  { key: 'general', label: 'General' },
  { key: 'respuesta', label: 'Respuesta automática' },
  { key: 'etiquetas', label: 'Etiquetas' },
  { key: 'cuenta', label: 'Cuenta' },
] as const

export function MailSettings({ box, access }: { box: Mailbox; access: MailAccess }) {
  const google = box.google
  const tab = SECTIONS.some(x => x.key === box.settingsTab) ? box.settingsTab! : 'general'
  return (
    <div className={s.settings}>
      <div className={s.settingsHead}>
        <h2 className={s.settingsTitle}><Settings size={20} aria-hidden="true" />Configuración</h2>
        <div className={s.settingsTabs} role="tablist" aria-label="Configuración de Correo">
          {SECTIONS.map(x => (
            <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} className={`${s.settingsTab} ${tab === x.key ? s.settingsTabOn : ''}`}
              onClick={() => box.openSettings(x.key)}>
              {x.key === 'etiquetas' && !google ? 'Carpetas y categorías' : x.label}
            </button>
          ))}
        </div>
      </div>
      {tab === 'general' && <General account={box.account} />}
      {tab === 'respuesta' && <AutoReplyForm account={box.account} />}
      {tab === 'etiquetas' && <Labels box={box} />}
      {tab === 'cuenta' && <Account account={box.account} access={access} />}
    </div>
  )
}

function Row({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className={s.srow}>
      <div><div className={s.srowTitle}>{title}</div>{desc && <div className={s.srowDesc}>{desc}</div>}</div>
      <div className={s.srowControl}>{children}</div>
    </div>
  )
}

function General({ account }: { account: MailAccountInfo }) {
  const google = account.provider === 'google'
  const [undo, setUndo] = useState(account.undoSeconds)
  const [signature, setSignature] = useState(account.signature)
  const [tabs, setTabs] = useState<MailTab[]>(account.tabs)
  const [shortcuts, setShortcuts] = useState(account.shortcuts)
  const [notify, setNotify] = useState(account.notify)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const extraTabs = TABS[account.provider].filter(t => t !== 'primary')
  const changed = undo !== account.undoSeconds || signature !== account.signature || shortcuts !== account.shortcuts || notify !== account.notify
    || [...tabs].sort().join() !== [...account.tabs].sort().join()

  const save = async () => {
    setSaving(true); setMsg(null)
    try {
      await updateSettings({ undoSeconds: undo, signature, tabs, shortcuts, notify })
      setMsg({ ok: true, text: 'Cambios guardados.' })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'No se pudo guardar' })
    } finally { setSaving(false) }
  }
  const toggleTab = (t: MailTab) => setTabs(v => v.includes(t) ? v.filter(x => x !== t) : [...v, t])

  return (
    <>
      <div className={s.settingsBody}>
        <Row title="Deshacer el envío" desc="Cuánto tiempo tienes para arrepentirte después de dar Enviar.">
          <label className={s.dates}>
            <span>Tiempo para cancelar:</span>
            <select value={undo} onChange={e => setUndo(Number(e.target.value))} aria-label="Segundos para deshacer">
              {UNDO_SECONDS.map(n => <option key={n} value={n}>{n} segundos</option>)}
            </select>
          </label>
        </Row>
        <Row title="Firma" desc="Se agrega al final de los correos que escribes. Solo texto.">
          <textarea value={signature} onChange={e => setSignature(e.target.value)} maxLength={2000} rows={4} aria-label="Firma"
            placeholder={'Ana López\nVentas · Pinturas del Centro\n222 123 4567'} />
        </Row>
        <Row title={google ? 'Pestañas de Recibidos' : 'Bandeja Prioritarios'}
          desc={google ? 'Elige qué pestañas ves. Lo que no esté en una pestaña aparece en Principal.' : 'Separa tu Bandeja de entrada en Prioritarios y Otros.'}>
          {google ? (
            <div className={s.opts}>
              <label className={s.opt}><input type="checkbox" checked disabled />Principal</label>
              {extraTabs.map(t => (
                <label key={t} className={s.opt}><input type="checkbox" checked={tabs.includes(t)} onChange={() => toggleTab(t)} />{TAB_LABEL.google[t]}</label>
              ))}
            </div>
          ) : (
            <div className={s.opts}>
              <label className={s.opt}><input type="radio" name="focused" checked={tabs.includes('other')} onChange={() => setTabs(['other'])} />Ordenar en Prioritarios y Otros</label>
              <label className={s.opt}><input type="radio" name="focused" checked={!tabs.includes('other')} onChange={() => setTabs([])} />No ordenar</label>
            </div>
          )}
        </Row>
        <Row title="Combinaciones de teclas" desc="Atajos para trabajar más rápido sin el mouse.">
          <div className={s.opts}>
            <label className={s.opt}><input type="radio" name="keys" checked={shortcuts} onChange={() => setShortcuts(true)} />Activadas</label>
            <label className={s.opt}><input type="radio" name="keys" checked={!shortcuts} onChange={() => setShortcuts(false)} />Desactivadas</label>
          </div>
          {shortcuts && (
            <div className={s.keys}>
              {SHORTCUTS.map(k => (
                <div key={k.text}>{k.keys.map(x => <span key={x} className={s.kbd}>{x}</span>)}<span>{k.text}</span></div>
              ))}
            </div>
          )}
        </Row>
        <Row title="Avisos de correo nuevo" desc="Llegan a las computadoras y celulares donde activaste los avisos de Matices.">
          <div className={s.opts}>
            <label className={s.opt}><input type="radio" name="notify" checked={notify} onChange={() => setNotify(true)} />Activados</label>
            <label className={s.opt}><input type="radio" name="notify" checked={!notify} onChange={() => setNotify(false)} />Desactivados</label>
          </div>
        </Row>
      </div>
      <div className={s.settingsFoot}>
        <button type="button" className="btn btn-primary" disabled={!changed || saving} onClick={() => void save()}>{saving ? 'Guardando…' : 'Guardar cambios'}</button>
        {msg && <span className={msg.ok ? s.saveMsg : s.saveErr} role="status">{msg.text}</span>}
      </div>
    </>
  )
}

function AutoReplyForm({ account }: { account: MailAccountInfo }) {
  const google = account.provider === 'google'
  const q = useCachedQuery<{ autoReply: AutoReply }>(account.canSettings ? '/api/email/autoreply' : null)
  const [form, setForm] = useState<AutoReply | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => { if (q.data && !form) setForm(q.data.autoReply) }, [q.data, form])

  if (!account.canSettings) {
    return (
      <div className={s.settingsBody}>
        <Row title="Respuesta automática" desc="Contesta sola mientras estás de vacaciones o fuera de la oficina.">
          <div className={s.note}>
            Para usar la respuesta automática{google ? '' : ' y las categorías'}, Matices necesita un permiso más de tu {PROVIDER_LABEL[account.provider]}.
            Vuelve a conectar tu correo y acepta el permiso de configuración.
          </div>
          <a className="btn btn-primary" style={{ width: 'fit-content' }} href={`/api/email/connect?provider=${account.provider}`}>Volver a conectar</a>
        </Row>
      </div>
    )
  }
  if (q.error && !q.data) {
    return <div className={s.settingsBody}><div className={s.errorBox} role="alert"><span style={{ flex: 1 }}>{(q.error as Error).message}</span><button type="button" className="btn btn-ghost" onClick={() => void q.reload()}>Reintentar</button></div></div>
  }
  if (!form) {
    return (
      <Loading className={s.settingsBody} label="Cargando respuesta automática…">
        {[0, 1, 2].map(i => <div key={i} className={s.srow}><div className={s.srowTitle}><SkText w="60%" /></div><div className={s.srowControl}><SkText w="80%" /></div></div>)}
      </Loading>
    )
  }
  const set = <K extends keyof AutoReply>(k: K, v: AutoReply[K]) => { setForm(f => f && { ...f, [k]: v }); setMsg(null) }
  const save = async () => {
    setSaving(true); setMsg(null)
    try {
      await saveAutoReply(form)
      setMsg({ ok: true, text: form.enabled ? 'Respuesta automática activada.' : 'Respuesta automática desactivada.' })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'No se pudo guardar' })
    } finally { setSaving(false) }
  }
  return (
    <>
      <div className={s.settingsBody}>
        <Row title="Respuesta automática" desc="Contesta sola a quien te escriba mientras estás de vacaciones o fuera de la oficina.">
          <div className={s.opts}>
            <label className={s.opt}><input type="radio" name="ar" checked={!form.enabled} onChange={() => set('enabled', false)} />Desactivada</label>
            <label className={s.opt}><input type="radio" name="ar" checked={form.enabled} onChange={() => set('enabled', true)} />Activada</label>
          </div>
        </Row>
        <Row title="Fechas" desc={google ? 'Sin último día, sigue activa hasta que la desactives.' : 'Elige el primer y el último día, o ninguno para que siga activa hasta que la desactives.'}>
          <div className={s.dates}>
            <label htmlFor="ar-start">Primer día</label>
            <input id="ar-start" type="date" value={form.start ?? ''} onChange={e => set('start', e.target.value || null)} />
            <label htmlFor="ar-end">Último día</label>
            <input id="ar-end" type="date" value={form.end ?? ''} min={form.start ?? undefined} onChange={e => set('end', e.target.value || null)} />
          </div>
        </Row>
        {google && (
          <Row title="Asunto">
            <input type="text" value={form.subject} onChange={e => set('subject', e.target.value)} maxLength={200} placeholder="Fuera de la oficina" aria-label="Asunto" />
          </Row>
        )}
        <Row title="Mensaje">
          <textarea value={form.message} onChange={e => set('message', e.target.value)} maxLength={4000} rows={6} aria-label="Mensaje"
            placeholder="Hola, estoy fuera de la oficina hasta el lunes. Te respondo en cuanto regrese." />
        </Row>
        <Row title="A quién" desc={google ? 'Solo a las personas de tus contactos de Google.' : 'Solo a las personas de tus contactos de Outlook (no a otras empresas).'}>
          <label className={s.opt}><input type="checkbox" checked={form.contactsOnly} onChange={e => set('contactsOnly', e.target.checked)} />Solo a mis contactos</label>
        </Row>
      </div>
      <div className={s.settingsFoot}>
        <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Plane size={16} aria-hidden="true" />{saving ? 'Guardando…' : 'Guardar cambios'}</button>
        {msg && <span className={msg.ok ? s.saveMsg : s.saveErr} role="status">{msg.text}</span>}
      </div>
    </>
  )
}

function Labels({ box }: { box: Mailbox }) {
  const google = box.google
  const [name, setName] = useState('')
  const [kind, setKind] = useState<MailLabel['kind']>(google ? 'label' : 'folder')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const groups: { kind: MailLabel['kind']; title: string }[] = google
    ? [{ kind: 'label', title: 'Etiquetas' }]
    : [{ kind: 'folder', title: 'Carpetas' }, ...(box.account.canSettings ? [{ kind: 'category' as const, title: 'Categorías' }] : [])]
  const create = async () => {
    if (!name.trim()) return
    setBusy(true); setMsg(null)
    try {
      await createLabel(name.trim(), kind)
      void box.reloadLabels()
      setName('')
      setMsg({ ok: true, text: kind === 'folder' ? 'Carpeta creada.' : kind === 'category' ? 'Categoría creada.' : 'Etiqueta creada.' })
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'No se pudo crear' }) } finally { setBusy(false) }
  }
  return (
    <div className={s.settingsBody}>
      {groups.map(g => {
        const list = box.labels.filter(l => l.kind === g.kind)
        return (
          <Row key={g.kind} title={g.title}
            desc={g.kind === 'label' ? 'Para ordenar tus conversaciones. Una conversación puede tener varias.' : g.kind === 'folder' ? 'Carpetas propias de tu correo, además de las de siempre.' : 'Colores para encontrar rápido tus mensajes.'}>
            {box.labelsLoading && !list.length ? <SkText w="40%" /> : list.length ? (
              <ul className={s.labelList}>
                {list.map(l => <li key={l.id}>{g.kind === 'folder' ? <span>{l.name}</span> : <LabelChip name={l.name} big />}</li>)}
              </ul>
            ) : <span className={s.srowDesc}>Todavía no tienes.</span>}
          </Row>
        )
      })}
      <Row title={google ? 'Crear etiqueta' : 'Crear'} desc={google ? 'Para cambiarles el nombre o borrarlas, hazlo desde Gmail.' : 'Para cambiarles el nombre o borrarlas, hazlo desde Outlook.'}>
        <form className={s.dates} onSubmit={e => { e.preventDefault(); void create() }}>
          {!google && (
            <select value={kind} onChange={e => setKind(e.target.value as MailLabel['kind'])} aria-label="Qué crear">
              <option value="folder">Carpeta</option>
              {box.account.canSettings && <option value="category">Categoría</option>}
            </select>
          )}
          <input type="text" value={name} onChange={e => setName(e.target.value)} maxLength={100} placeholder="Nombre" aria-label="Nombre" style={{ width: 240 }} />
          <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}>{busy ? 'Creando…' : 'Crear'}</button>
        </form>
        {msg && <span className={msg.ok ? s.saveMsg : s.saveErr} role="status">{msg.text}</span>}
      </Row>
    </div>
  )
}

function Account({ account, access }: { account: MailAccountInfo; access: MailAccess }) {
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const name = PROVIDER_LABEL[account.provider]
  const disconnect = async () => {
    setBusy(true); setError('')
    try {
      await disconnectMail()
      window.location.assign('/correo')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo desconectar')
      setBusy(false)
    }
  }
  return (
    <div className={s.settingsBody}>
      <Row title="Cuenta conectada" desc={`Tu ${name} se usa solo dentro de Matices y solo lo ves tú.`}>
        <strong style={{ color: 'var(--ink)' }}>{account.name ? `${account.name} · ` : ''}{account.email}</strong>
        <span className={s.srowDesc}>Nadie del equipo de Matices lee tus correos, no se usan para entrenar inteligencia artificial ni para publicidad, y no se venden.</span>
      </Row>
      <Row title="Cambiar de cuenta" desc="Conecta otra cuenta en lugar de esta.">
        <div className={s.opts}>
          {access.microsoft && <a className="btn btn-ghost" href="/api/email/connect?provider=microsoft">Conectar otra cuenta de Outlook</a>}
          {access.google && <a className="btn btn-ghost" href="/api/email/connect?provider=google">Conectar otra cuenta de Gmail</a>}
        </div>
      </Row>
      <Row title="Desconectar" desc="Matices deja de entrar a tu correo. Tus correos siguen en tu cuenta.">
        <button type="button" className="btn btn-ghost" style={{ width: 'fit-content', color: 'var(--danger-ink)' }} onClick={() => setAsk(true)}>
          <Unplug size={16} aria-hidden="true" />Desconectar {name}
        </button>
      </Row>
      <ConfirmDialog open={ask} title={`¿Desconectar tu ${name}?`} confirmLabel="Desconectar" busyLabel="Desconectando…" busy={busy} error={error}
        onConfirm={() => void disconnect()} onCancel={() => { setAsk(false); setError('') }}>
        Matices deja de entrar a tu correo y se borra el acceso. Tus correos siguen en tu cuenta; para quitar el permiso por completo, hazlo también desde la configuración del correo.
      </ConfirmDialog>
    </div>
  )
}
