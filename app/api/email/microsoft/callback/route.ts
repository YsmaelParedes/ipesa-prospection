import type { NextRequest } from 'next/server'
import { oauthCallback } from '@/lib/mail/callback'

/** GET /api/email/microsoft/callback — regreso de Microsoft al conectar Outlook (lib/mail/callback.ts). */
export function GET(req: NextRequest) {
  return oauthCallback(req, 'microsoft')
}
