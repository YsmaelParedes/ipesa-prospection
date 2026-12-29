'use client'

import { Suspense, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { AuthAlert, AuthField, AuthHeader, AuthIcon, PasswordField, ResendConfirmation, SubmitButton } from '@/components/AuthUI'
import { APP_NAME } from '@/lib/brand'
import { safeNext } from '@/lib/safeNext'
import { TURNSTILE_SITE_KEY, Turnstile, type TurnstileHandle } from '@/components/Turnstile'

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>
}

function LoginForm() {
  const params = useSearchParams()
  const nextParam = params.get('next')
  const linkError = params.get('error') === 'enlace'
  const confirmed = params.get('confirmado') === '1'

  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [unconfirmed, setUnconfirmed] = useState('')
  const [captcha, setCaptcha] = useState('')
  const [askBox, setAskBox] = useState(false)  // Cloudflare pide marcar su casilla
  const turnstile = useRef<TurnstileHandle>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setUnconfirmed('')
    setLoading(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, captcha }),
      })
      const data = await res.json().catch(() => ({}))
      if (data.code === 'EMAIL_NOT_CONFIRMED') { setUnconfirmed(email.trim().toLowerCase()); turnstile.current?.reset(); return }
      if (!res.ok) { setError(data.error || 'No pudimos iniciar sesión.'); turnstile.current?.reset(); return }
      // Sin ?next=, al inicio. Antes pasa por la verificación en dos pasos: pide el
      // código a quien la activó y se la recomienda a quien no (se puede saltar)
      const target = nextParam ? safeNext(nextParam) : safeNext(data.home)
      window.location.href = `/verificacion?next=${encodeURIComponent(target)}`
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <AuthHeader title="Hola de nuevo" subtitle="Entra para ver lo que toca hoy en tu tienda." />
      {linkError && <AuthAlert kind="info">El enlace no es válido o ya venció. Inicia sesión o solicita uno nuevo.</AuthAlert>}
      {confirmed && !error && <AuthAlert kind="success">Listo, tu correo quedó confirmado. Entra con tu contraseña para continuar.</AuthAlert>}
      {error && <AuthAlert>{error}</AuthAlert>}
      {unconfirmed && (
        <AuthAlert kind="info">
          Tu correo aún no está confirmado. Abre el enlace que te enviamos a <strong>{unconfirmed}</strong>.
          <ResendConfirmation email={unconfirmed} />
        </AuthAlert>
      )}
      <form onSubmit={submit} className="auth-form">
        <AuthField
          label="Correo electrónico" icon={AuthIcon.mail} type="email" value={email}
          onChange={e => setEmail(e.target.value)} autoComplete="email" autoFocus required maxLength={254}
          placeholder="tu@correo.com"
        />
        <PasswordField label="Contraseña" value={password} onChange={setPassword}
          labelAside={<Link href="/recuperar" className="auth-link">¿La olvidaste?</Link>} />
        <Turnstile ref={turnstile} action="login" onToken={setCaptcha} onInteractive={setAskBox} />
        <SubmitButton dark loading={loading} disabled={!!TURNSTILE_SITE_KEY && !captcha}>
          {loading ? 'Entrando…' : TURNSTILE_SITE_KEY && !captcha ? (askBox ? 'Marca la casilla de arriba' : 'Verificando…') : 'Entrar'}
        </SubmitButton>
      </form>
      <p className="auth-alt">¿Tu tienda aún no usa {APP_NAME}? <Link href="/registro" className="auth-link strong">Crea tu cuenta gratis</Link></p>
    </>
  )
}
