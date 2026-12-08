import { NextResponse, type NextRequest } from 'next/server'
import { scheduledOf, snoozedOf } from '@/lib/mail/later'
import { matchContacts, mailFailure, requireMail } from '@/lib/mail/server'
import { isMailFolder, isMailTab, type MailListItem, type MailListPage } from '@/lib/mail/types'
import { isProviderId } from '@/lib/mail/validate'

/** Correos de la lista que pueden estar en Contactos: quien escribió (y en Enviados, a quién). */
const emailsOf = (items: MailListItem[], me: string) =>
  items.flatMap(i => [...i.from, ...i.to].map(a => a.email)).filter(e => e && e !== me)

/**
 * GET /api/email/messages?folder=inbox&tab=&label=&q=&page=&contacts=1 — una
 * página de la carpeta, la pestaña, la etiqueta o la búsqueda. Programados y
 * Pospuestos salen de la base (solo ids y horas) y se completan con Gmail u
 * Outlook. `contacts=1`: solo lo que escribieron personas de Contactos.
 */
export async function GET(req: NextRequest) {
  const m = await requireMail()
  if (m instanceof Response) return m
  const sp = req.nextUrl.searchParams
  const folder = sp.get('folder') ?? 'inbox'
  if (!isMailFolder(folder)) return NextResponse.json({ error: 'Carpeta inválida' }, { status: 400 })
  const tab = sp.get('tab')
  if (tab !== null && !isMailTab(tab)) return NextResponse.json({ error: 'Pestaña inválida' }, { status: 400 })
  const label = sp.get('label')
  if (label !== null && !isProviderId(label)) return NextResponse.json({ error: 'Etiqueta inválida' }, { status: 400 })
  const q = (sp.get('q') ?? '').trim().slice(0, 500) || null
  const page = sp.get('page')
  if (page && page.length > 4000) return NextResponse.json({ error: 'Página inválida' }, { status: 400 })
  const onlyContacts = sp.get('contacts') === '1'
  const me = m.account.email
  try {
    let result: MailListPage
    if (folder === 'scheduled' && !q) {
      const rows = await scheduledOf(m.ctx.uid)
      const items = await m.client.draftItems(rows.map(r => r.draft_id))
      result = {
        items: rows.flatMap(r => {
          const item = items.find(i => i.draftId === r.draft_id)
          return item ? [{ ...item, at: r.send_at, failed: r.status === 'failed' }] : []
        }),
        next: null, total: rows.length,
      }
    } else if (folder === 'snoozed' && !q) {
      const rows = await snoozedOf(m.ctx.uid)
      const items = await m.client.items(rows.map(r => r.item_id))
      result = {
        items: rows.flatMap(r => { const item = items.find(i => i.id === r.item_id); return item ? [{ ...item, at: r.until }] : [] }),
        next: null, total: rows.length,
      }
    } else {
      result = await m.client.list(folder, { q, page, tab: folder === 'inbox' ? tab : null, label })
      // Los programados no se ven en Borradores (como en Gmail)
      if (folder === 'drafts' && !q && result.items.length) {
        const scheduled = new Set((await scheduledOf(m.ctx.uid)).map(r => r.draft_id))
        result.items = result.items.filter(i => !i.draftId || !scheduled.has(i.draftId))
      }
    }
    const contacts = await matchContacts(m.ctx.storeId, emailsOf(result.items, me), 80).catch(() => ({}))
    if (onlyContacts) result.items = result.items.filter(i => i.from.some(a => a.email in contacts))
    return NextResponse.json({ ...result, contacts })
  } catch (error) {
    return mailFailure('GET /api/email/messages', error, 'No se pudieron cargar tus correos')
  }
}
