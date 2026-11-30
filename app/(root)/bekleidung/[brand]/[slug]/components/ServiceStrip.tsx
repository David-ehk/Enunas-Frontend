'use client'

import { useState } from 'react'
import { Mail } from 'lucide-react'
import { newsletterMailto } from '@/lib/newsletterMailto'

const HEADING = 'font-league-spartan text-xs font-semibold uppercase tracking-[0.2em] text-enunas-black mb-3'
const BODY = 'font-cormorant text-lg leading-snug text-enunas-gray-dark'
const LINK = 'underline underline-offset-4 transition-colors duration-300 ease-out-quart hover:text-enunas-purple'

/** Service notes and newsletter sign-up at the foot of the product page. */
export default function ServiceStrip() {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'error' | 'opened'>('idle')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const mailto = newsletterMailto(email)
    if (!mailto) {
      setStatus('error')
      return
    }
    window.location.href = mailto
    setStatus('opened')
  }

  return (
    <section aria-label="Service und Newsletter" className="bg-enunas-off-white px-6 lg:px-12 py-16 md:py-24 text-center">
      <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-8">
        <div>
          <h3 className={HEADING}>Versand</h3>
          <p className={BODY}>Wir liefern nur innerhalb Deutschlands.</p>
        </div>
        <div>
          <h3 className={HEADING}>Für dich da</h3>
          <a href="mailto:info@enunas.com" className={`${BODY} ${LINK}`}>info@enunas.com</a>
          <p className={`${BODY} mt-1`}>Mo–Sa, 10:00–18:00 Uhr</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="max-w-2xl mx-auto mt-14 md:mt-20">
        <div className="flex items-center gap-3 border-b border-enunas-black pb-1 transition-colors duration-300 focus-within:border-enunas-purple">
          <Mail aria-hidden className="w-6 h-6 shrink-0 text-enunas-black" strokeWidth={1} />
          <input
            type="email"
            value={email}
            onChange={e => { setEmail(e.target.value); setStatus('idle') }}
            placeholder="Newsletter-E-Mail"
            aria-label="E-Mail Adresse für den Newsletter"
            aria-invalid={status === 'error'}
            // 16px keeps iPhone Safari from zooming in on focus.
            className="min-w-0 flex-1 bg-transparent py-3 text-center text-base font-league-spartan text-enunas-black placeholder:text-enunas-gray-medium focus:outline-none"
          />
          <button type="submit" className="shrink-0 py-3 font-league-spartan text-xs uppercase tracking-[0.15em] text-enunas-black transition-colors duration-300 ease-out-quart hover:text-enunas-purple focus-visible:underline">
            Anmelden
          </button>
        </div>
        {status === 'error' && (
          <p role="alert" className="mt-3 text-sm font-league-spartan text-enunas-error">
            Bitte gib eine gültige E-Mail-Adresse ein.
          </p>
        )}
        {status === 'opened' && (
          <p role="status" className="mt-3 text-sm font-league-spartan text-enunas-gray-dark">
            Sende die vorbereitete E-Mail ab, um dich anzumelden. Öffnet sich kein E-Mail-Programm, schreib uns an info@enunas.com.
          </p>
        )}
      </form>
    </section>
  )
}
