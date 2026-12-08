import { NextResponse, type NextRequest } from 'next/server'
import { mailAccess } from '@/lib/mailAccess'
import { accountInfo, deleteMailAccount, getMailAccount, updateMailSettings, type MailSettingsPatch } from '@/lib/mail/account'
import { requireMailStore } from '@/lib/mail/server'
import { requireUser } from '@/lib/supabase-server'
import { TABS, UNDO_SECONDS, type MailTab } from '@/lib/mail/types'
import { jsonError, readJson, serverError } from '@/lib/validation'

/** GET /api/email/account — la cuenta conectada de esta persona (o null) y con qué puede conectarse. */
export async function GET() {
  const ctx = await requireMailStore()
  if (ctx instanceof Response) return ctx
  try {
    const row = await getMailAccount(ctx.uid)
    const access = mailAccess({ plan: ctx.plan, mail_pilot: ctx.store.mail_pilot })
    // Una cuenta de Gmail en una tienda que ya no lo permite queda como no conectada
    return NextResponse.json({ account: row && access[row.provider] ? accountInfo(row) : null, access })
  } catch (error) {
    return serverError('GET /api/email/account', error, 'No se pudo cargar tu correo')
  }
}

/** PATCH /api/email/account — { signature?, undoSeconds?, tabs?, shortcuts?, notify? } */
export async function PATCH(req: NextRequest) {
  const ctx = await requireMailStore()
  if (ctx instanceof Response) return ctx
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const patch: MailSettingsPatch = {}
  if ('signature' in body) {
    if (typeof body.signature !== 'string' || body.signature.length > 2000) return jsonError('La firma puede tener hasta 2,000 caracteres')
    patch.signature = body.signature.replace(/\r\n/g, '\n')
  }
  if ('undoSeconds' in body) {
    if (!UNDO_SECONDS.includes(body.undoSeconds as 5)) return jsonError('Elige 5, 10, 20 o 30 segundos')
    patch.undo_seconds = body.undoSeconds as number
  }
  if ('tabs' in body) {
    const all: MailTab[] = [...TABS.google, ...TABS.microsoft].filter(t => t !== 'primary')
    if (!Array.isArray(body.tabs) || !body.tabs.every(t => all.includes(t as MailTab))) return jsonError('Pestañas inválidas')
    patch.tabs = [...new Set(body.tabs as string[])].join(',')
  }
  if ('shortcuts' in body) {
    if (typeof body.shortcuts !== 'boolean') return jsonError('Valor inválido')
    patch.shortcuts = body.shortcuts
  }
  if ('notify' in body) {
    if (typeof body.notify !== 'boolean') return jsonError('Valor inválido')
    patch.notify = body.notify
  }
  try {
    if (!(await getMailAccount(ctx.uid))) return jsonError('Conecta tu correo primero', 404)
    await updateMailSettings(ctx.uid, patch)
    const row = await getMailAccount(ctx.uid)
    return NextResponse.json({ account: row ? accountInfo(row) : null })
  } catch (error) {
    return serverError('PATCH /api/email/account', error, 'No se pudo guardar')
  }
}

/** DELETE /api/email/account — desconectar: el acceso se borra al momento (y en Google se cancela). */
export async function DELETE() {
  // Desconectar se permite aunque la tienda ya no tenga Correo
  const user = await requireUser()
  if (user instanceof Response) return user
  try {
    await deleteMailAccount(user.id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return serverError('DELETE /api/email/account', error, 'No se pudo desconectar tu correo')
  }
}
