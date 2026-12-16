'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { AuthAlert, AuthField, AuthHeader, AuthIcon, PasswordField, SubmitButton } from '@/components/AuthUI'
import { Loading, Sk } from '@/components/Skeleton'
import { safeNext } from '@/lib/safeNext'

type Status = { enrolled: boolean; aal: string; email?: string; asksPassword?: boolean }
type Setup = { factorId?: string; qr: string; secret: string }

/**
 * Verificación en dos pasos (lib/aal.ts). Se llega aquí después de iniciar sesión:
 *  · quien ya la activó escribe el código de su app (sin él no entra);
 *  · quien no, ve la recomendación de activarla («Ahora no» sigue adelante).
 * Con ?activar=1 (desde Configuración › Seguridad) va directo al QR.
 */
export default function VerificationPage() {
  return <Suspense><Verification /></Suspense>
}

function Verification() {
  const params = useSearchParams()
  const next = safeNext(params.get('next'))
  const [status, setStatus] = useState<Status | null>(null)
  const [setup, setSetup] = useState<Setup | null>(null)
  const [activating, setActivating] = useState(false)
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const started = useRef(false)

  const activate = async () => {
    setActivating(true)
    setError('')
    try {
      const r = await fetch('/api/auth/mfa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'enroll', ...(password ? { password } : {}) }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error || 'No se pudo preparar el código QR. Intenta de nuevo.'); setActivating(false); return }
      setPassword('')
      setSetup(d)
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
      setActivating(false)
    }
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    ;(async () => {
      try {
        const r = await fetch('/api/auth/mfa', { cache: 'no-store' })
        if (r.status === 401) { window.location.replace(`/login?next=${encodeURIComponent(next)}`); return }
        const s: Status = await r.json()
        if (!r.ok) { setError((s as { error?: string }).error || 'No se pudo revisar la verificación.'); return }
        if (s.enrolled && s.aal === 'aal2') { window.location.replace(next); return }
        setStatus(s)
        if (!s.enrolled && params.get('activar') === '1' && !s.asksPassword) activate()
      } catch {
        setError('Error de conexión. Recarga la página.')
      }
    })()
  // eslint-disable-next-line react-hooks/exhaustive-deps -- una sola vez al abrir
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const r = await fetch('/api/auth/mfa', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify', code, factorId: setup?.factorId }),
      })
      const d = await r.json().catch(() => ({}))
      if (r.status === 401) { window.location.replace(`/login?next=${encodeURIComponent(next)}`); return }
      if (!r.ok) { setError(d.error || 'No se pudo verificar el código.'); setCode(''); return }
      window.location.href = next
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    window.location.href = '/login'
  }
  const skip = () => { window.location.href = next }

  const codeField = (
    <AuthField
      label="Código de 6 números" icon={AuthIcon.lock} value={code} required autoFocus
      onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
      inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} placeholder="000000"
    />
  )
  const signedAs = status?.email && <>Entraste como <strong>{status.email}</strong>. </>

  if (!status) {
    return (
      <>
        <AuthHeader title="Verificación en dos pasos" />
        {error ? <AuthAlert>{error}</AuthAlert> : (
          <Loading label="Revisando tu cuenta…"><Sk h={14} w="80%" /><Sk h={44} r={8} style={{ marginTop: 20 }} /><Sk h={48} r={8} style={{ marginTop: 16 }} /></Loading>
        )}
      </>
    )
  }

  // Ya la activó: sin el código no entra
  if (status.enrolled) {
    return (
      <>
        <AuthHeader title="Escribe tu código" subtitle="Abre tu app de autenticación y escribe los 6 números de Matices." />
        {error && <AuthAlert>{error}</AuthAlert>}
        <form onSubmit={submit} className="auth-form">
          {codeField}
          <SubmitButton dark loading={loading} disabled={code.length !== 6}>{loading ? 'Verificando…' : 'Entrar'}</SubmitButton>
        </form>
        <p className="auth-hint" style={{ marginTop: 16 }}>¿Perdiste o cambiaste de celular? Pide a un administrador de tu tienda que restablezca tu verificación.</p>
        <p className="auth-alt">{signedAs}<button type="button" className="auth-link strong link-btn" onClick={logout}>Cerrar sesión</button></p>
      </>
    )
  }

  // No la tiene: se la recomendamos
  if (!setup) {
    return (
      <>
        <AuthHeader title="Protege tu cuenta" subtitle="Activa la verificación en dos pasos: además de tu contraseña, Matices te pedirá un código de tu celular. Así nadie entra a tu tienda aunque sepa tu contraseña." />
        {error && <AuthAlert>{error}</AuthAlert>}
        <ul className="mfa-why">
          <li><ShieldCheck size={16} aria-hidden="true" />Tus clientes, cotizaciones y ventas quedan protegidos aunque alguien vea tu contraseña.</li>
          <li><ShieldCheck size={16} aria-hidden="true" />Toma un minuto y se hace una sola vez, con una app gratis.</li>
        </ul>
        <form className="auth-form" onSubmit={e => { e.preventDefault(); activate() }}>
          {status.asksPassword && <PasswordField label="Tu contraseña, para activarla" value={password} onChange={setPassword} />}
          <SubmitButton dark loading={activating}>{activating ? 'Preparando…' : 'Activar ahora'}</SubmitButton>
          <button type="button" className="btn btn-ghost mfa-skip" onClick={skip}>Ahora no</button>
        </form>
        <p className="auth-alt">{signedAs}Puedes activarla cuando quieras en Configuración › Seguridad.</p>
      </>
    )
  }

  return (
    <>
      <AuthHeader title="Activa tu verificación" subtitle="Se hace una sola vez:" />
      {error && <AuthAlert>{error}</AuthAlert>}
      <ol className="mfa-steps">
        <li>Instala una app de autenticación en tu celular, como <strong>Google Authenticator</strong> o <strong>Microsoft Authenticator</strong>.</li>
        <li>En la app, toca <strong>+</strong> y escanea este código:</li>
      </ol>
      <div className="mfa-qr">
        <img src={setup.qr} alt="Código QR para tu app de autenticación" width={184} height={184} />
        <div className="mfa-key">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>¿No puedes escanear? Escribe esta clave en la app:</span>
          <code>{setup.secret.match(/.{1,4}/g)?.join(' ')}</code>
        </div>
      </div>
      <ol className="mfa-steps" start={3}>
        <li>Escribe el código de 6 números que aparece en la app.</li>
      </ol>
      <form onSubmit={submit} className="auth-form">
        {codeField}
        <SubmitButton dark loading={loading} disabled={code.length !== 6}>{loading ? 'Activando…' : 'Activar y entrar'}</SubmitButton>
        <button type="button" className="btn btn-ghost mfa-skip" onClick={skip}>Ahora no</button>
      </form>
    </>
  )
}
