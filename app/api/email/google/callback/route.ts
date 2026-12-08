import type { NextRequest } from 'next/server'
import { oauthCallback } from '@/lib/mail/callback'

/** GET /api/email/google/callback — regreso de Google al conectar Gmail (lib/mail/callback.ts). */
export function GET(req: NextRequest) {
  return oauthCallback(req, 'google')
}
