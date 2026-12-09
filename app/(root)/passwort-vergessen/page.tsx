'use client'

import { useState } from 'react'
import Link from 'next/link'
import Navbar from '@/app/Homepage/components/navbar'
import Footer from '@/app/Homepage/components/footer'
import { authApi } from '@/lib/api/modules/authApi'
import { FetchError } from '@/lib/api'
import { validateResetInput } from '@/lib/passwordReset'

const inputClass =
  'w-full border border-enunas-gray-light px-4 py-3 text-[14px] text-enunas-black placeholder-enunas-gray-medium focus:outline-none focus:border-enunas-purple transition-colors duration-200'

const buttonClass =
  'w-full bg-enunas-purple text-white py-4 font-cormorant text-[18px] tracking-[0.06em] hover:bg-enunas-purple-dark transition-colors duration-300 ease-out-expo disabled:opacity-60 disabled:cursor-not-allowed'

type Step = 'email' | 'code' | 'done'

// One screen for customers and brand partners: both use the same public backend routes.
export default function PasswortVergessenPage() {
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const requestCode = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await authApi.requestPasswordReset(email.trim())
      setStep('code')
    } catch (err) {
      // An unknown address gets the same answer as a known one, so the form cannot be used to probe
      // for accounts. Anything else (network, rate limit, server) is a real failure.
      if (err instanceof FetchError && err.status === 404) setStep('code')
      else setError('Der Code konnte nicht gesendet werden. Bitte versuche es später erneut.')
    } finally {
      setSubmitting(false)
    }
  }

  const submitReset = async (e: React.FormEvent) => {
    e.preventDefault()
    const problem = validateResetInput({ code, password, repeat })
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      await authApi.resetPassword({ token: code.trim(), newPassword: password })
      setStep('done')
    } catch {
      setError('Der Code ist ungültig oder abgelaufen. Bitte fordere einen neuen Code an.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-white px-6 pb-24 font-league-spartan" style={{ paddingTop: '120px' }}>
        <div className="max-w-md mx-auto">
          <h1 className="font-cormorant text-3xl sm:text-4xl font-light text-enunas-black mb-3" style={{ letterSpacing: '0.02em' }}>
            Passwort zurücksetzen
          </h1>

          {step === 'email' && (
            <form onSubmit={requestCode} className="space-y-4">
              <p className="text-sm text-enunas-gray-medium leading-relaxed mb-6">
                Gib die E-Mail-Adresse deines Kontos ein. Wir senden dir einen 6-stelligen Code.
              </p>
              <input
                type="email"
                name="email"
                placeholder="E-Mail"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoComplete="email"
                className={inputClass}
              />
              {error && <p role="alert" className="text-[13px] text-enunas-error">{error}</p>}
              <button type="submit" disabled={submitting} className={buttonClass}>
                {submitting ? 'Bitte warten…' : 'Code senden'}
              </button>
            </form>
          )}

          {step === 'code' && (
            <form onSubmit={submitReset} className="space-y-4">
              <p className="text-sm text-enunas-gray-medium leading-relaxed mb-6">
                Falls ein Konto mit dieser Adresse existiert, haben wir einen Code gesendet. Er ist nur kurz gültig.
              </p>
              <input
                type="text"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="6-stelliger Code"
                value={code}
                onChange={e => setCode(e.target.value)}
                required
                className={`${inputClass} tabular-nums tracking-[0.3em]`}
              />
              <input
                type="password"
                name="new-password"
                placeholder="Neues Passwort (mind. 8 Zeichen)"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
                className={inputClass}
              />
              <input
                type="password"
                name="repeat-password"
                placeholder="Neues Passwort wiederholen"
                value={repeat}
                onChange={e => setRepeat(e.target.value)}
                required
                autoComplete="new-password"
                className={inputClass}
              />
              {error && <p role="alert" className="text-[13px] text-enunas-error">{error}</p>}
              <button type="submit" disabled={submitting} className={buttonClass}>
                {submitting ? 'Bitte warten…' : 'Passwort speichern'}
              </button>
              <button
                type="button"
                onClick={() => { setStep('email'); setError(null); setCode('') }}
                className="block mx-auto text-xs uppercase tracking-[0.12em] text-enunas-gray-medium hover:text-enunas-black transition-colors duration-200"
              >
                Neuen Code anfordern
              </button>
            </form>
          )}

          {step === 'done' && (
            <div className="space-y-6">
              <p className="text-sm text-enunas-gray-dark leading-relaxed">
                Dein Passwort wurde geändert. Du kannst dich jetzt anmelden.
              </p>
              <div className="flex flex-col gap-3 text-xs uppercase tracking-[0.12em]">
                <Link href="/account" className="text-enunas-purple hover:text-enunas-purple-light transition-colors duration-200">
                  Zur Kundenanmeldung
                </Link>
                <Link href="/dashboard/login" className="text-enunas-gray-medium hover:text-enunas-black transition-colors duration-200">
                  Zur Anmeldung für Marken
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  )
}
