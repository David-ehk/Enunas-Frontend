'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import Navbar from '@/app/Homepage/components/navbar'
import Footer from '@/app/Homepage/components/footer'
import { authApi } from '@/lib/api/modules/authApi'
import {
  withdrawalApi,
  type NotWithdrawableReason, type WithdrawalLookup, type WithdrawalLookupItem, type WithdrawalReceipt,
} from '@/lib/api/modules/withdrawalApi'
import {
  blockedReasons, defaultSelection, formatReceivedAt, reasonText, receiptGroups, removeBlocked,
  withdrawalErrorMessage,
} from '@/lib/withdrawal'
import { withdrawalCopy } from '@/lib/withdrawalCopy'
import { LEGAL_LINKS } from '@/lib/legal/seller'
import PrimaryButton from '@/components/ui/PrimaryButton'

const NOTE_MAX = 1000

const inputClass =
  'w-full border border-enunas-gray-light px-4 py-3 text-[14px] text-enunas-black placeholder-enunas-gray-medium focus:outline-none focus-visible:border-enunas-purple focus-visible:ring-1 focus-visible:ring-enunas-purple transition-colors duration-200'

const linkButtonClass =
  'block mx-auto text-xs uppercase tracking-[0.12em] text-enunas-gray-medium hover:text-enunas-black transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-enunas-purple'

type Step = 'form' | 'items' | 'summary' | 'done'

function itemLabel(it: WithdrawalLookupItem) {
  const variant = [it.size, it.color].filter(Boolean).join(', ')
  return variant ? `${it.productName} (${variant})` : it.productName
}

function ItemLine({ it }: { it: WithdrawalLookupItem }) {
  return (
    <>
      <span className="block text-[11px] uppercase tracking-[0.1em] text-enunas-gray-medium">{it.brandName}</span>
      <span className="block font-cormorant text-lg text-enunas-black">{itemLabel(it)}</span>
      <span className="block text-xs text-enunas-gray-medium">
        {withdrawalCopy.page.quantity}: {it.quantity}
      </span>
    </>
  )
}

function WithdrawalFlow() {
  const params = useSearchParams()
  const [step, setStep] = useState<Step>('form')
  const [orderNumber, setOrderNumber] = useState(params.get('order') ?? '')
  const [email, setEmail] = useState('')
  const [note, setNote] = useState('')
  const [lookup, setLookup] = useState<WithdrawalLookup | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [blocked, setBlocked] = useState<Map<number, NotWithdrawableReason>>(new Map())
  const [receipt, setReceipt] = useState<WithdrawalReceipt | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Logged-in customers get their email pre-filled; failure is silent, the field stays editable.
  useEffect(() => {
    if (!localStorage.getItem('enunas_token')) return
    let cancelled = false
    authApi.getMe()
      .then(me => { if (!cancelled && me.email) setEmail(prev => prev || me.email) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  const items = lookup?.items ?? []
  const chosen = items.filter(i => selected.includes(i.itemId))

  const doLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const result = await withdrawalApi.lookup(orderNumber, email)
      setLookup(result)
      setSelected(defaultSelection(result.items))
      setBlocked(new Map())
      setStep('items')
    } catch (err) {
      setError(withdrawalErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const toggle = (id: number) =>
    setSelected(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))

  const confirm = async () => {
    setError(null)
    setSubmitting(true)
    try {
      const result = await withdrawalApi.submit({
        orderNumber, email, itemIds: selected, note: note.trim() || undefined,
      })
      setReceipt(result)
      setStep('done')
    } catch (err) {
      const reasons = blockedReasons(err)
      if (reasons.size > 0) {
        setBlocked(reasons)
        setSelected(prev => removeBlocked(prev, reasons))
        setStep('items')
      }
      setError(withdrawalErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const { page } = withdrawalCopy
  const errorEl = error && <p role="alert" className="text-[13px] text-enunas-error">{error}</p>

  return (
    <main className="min-h-screen bg-white px-6 pb-24 font-league-spartan" style={{ paddingTop: '120px', paddingInline: '24px' }}>
      <div className="max-w-2xl mx-auto">
        <h1 className="font-cormorant text-3xl sm:text-4xl font-light text-enunas-black mb-3" style={{ letterSpacing: '0.02em' }}>
          {step === 'done' ? withdrawalCopy.labels.received : page.title}
        </h1>

        {step === 'form' && (
          <form onSubmit={doLookup} className="space-y-4">
            <p className="text-sm text-enunas-gray-medium leading-relaxed mb-6">{page.intro}</p>
            <div>
              <label htmlFor="wd-order" className="block text-xs uppercase tracking-[0.12em] text-enunas-gray-medium mb-2">{page.orderNumber}</label>
              <input id="wd-order" name="orderNumber" value={orderNumber} onChange={e => setOrderNumber(e.target.value)}
                required autoComplete="off" className={inputClass} />
            </div>
            <div>
              <label htmlFor="wd-email" className="block text-xs uppercase tracking-[0.12em] text-enunas-gray-medium mb-2">{page.email}</label>
              <input id="wd-email" type="email" name="email" value={email} onChange={e => setEmail(e.target.value)}
                required autoComplete="email" className={inputClass} />
            </div>
            <div>
              <label htmlFor="wd-note" className="block text-xs uppercase tracking-[0.12em] text-enunas-gray-medium mb-2">{page.note}</label>
              <textarea id="wd-note" name="note" value={note} onChange={e => setNote(e.target.value)}
                maxLength={NOTE_MAX} rows={4} className={inputClass} />
              <p className="mt-1 text-right text-xs text-enunas-gray-medium tabular-nums">{note.length}/{NOTE_MAX}</p>
            </div>
            {errorEl}
            <PrimaryButton type="submit" disabled={submitting}>
              {submitting ? page.waiting : page.lookup}
            </PrimaryButton>
            <Link
              href={LEGAL_LINKS.withdrawalInstruction}
              className="block w-fit mx-auto pt-2 text-[13px] text-enunas-purple underline underline-offset-4 transition-opacity duration-300 ease-out-expo hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-enunas-purple"
            >
              {page.instruction}
            </Link>
          </form>
        )}

        {step === 'items' && (
          <div className="space-y-6">
            <p className="text-sm text-enunas-gray-medium leading-relaxed">
              {page.orderLabel} {lookup?.orderNumber}. {page.pickItems}
            </p>
            <ul className="divide-y divide-enunas-gray-light border-y border-enunas-gray-light">
              {items.map(it => {
                const blockedReason = blocked.get(it.itemId)
                const disabled = !it.withdrawable || blocked.has(it.itemId)
                const reason = blockedReason ?? it.reasonNotWithdrawable
                return (
                  <li key={it.itemId} className={disabled ? 'opacity-70' : ''}>
                    <label className={`flex gap-4 py-5 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                      <input
                        type="checkbox"
                        checked={selected.includes(it.itemId)}
                        disabled={disabled}
                        onChange={() => toggle(it.itemId)}
                        className="mt-1 h-4 w-4 accent-enunas-purple focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple"
                      />
                      <span className="flex-1">
                        <ItemLine it={it} />
                        <span className={`mt-1 block text-xs ${disabled ? 'text-enunas-error' : 'text-enunas-gray-dark'}`}>
                          {disabled ? reasonText(reason ?? null, it.deadline) : withdrawalCopy.status[it.status]}
                        </span>
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
            {items.some(it => (blocked.get(it.itemId) ?? it.reasonNotWithdrawable) === 'DEADLINE_PASSED') && (
              <p className="text-sm text-enunas-gray-medium leading-relaxed">{page.lateHint}</p>
            )}
            {errorEl}
            <PrimaryButton type="button" disabled={selected.length === 0} onClick={() => { setError(null); setStep('summary') }}>
              {page.next}
            </PrimaryButton>
            <button type="button" onClick={() => { setError(null); setStep('form') }} className={linkButtonClass}>{page.back}</button>
          </div>
        )}

        {step === 'summary' && (
          <div className="space-y-6">
            <p className="text-sm text-enunas-gray-medium leading-relaxed">{page.summary}</p>
            <dl className="m-0 space-y-3 pb-6">
              {[
                { label: page.nameLabel, value: lookup?.customerName },
                { label: page.orderLabel, value: lookup?.orderNumber },
                { label: page.receiptTo, value: email },
              ].filter(row => row.value).map(row => (
                <div key={row.label}>
                  <dt className="text-xs uppercase tracking-[0.12em] text-enunas-gray-medium mb-1">{row.label}</dt>
                  <dd className="m-0 text-sm text-enunas-gray-dark break-words">{row.value}</dd>
                </div>
              ))}
            </dl>
            <ul className="divide-y divide-enunas-gray-light border-y border-enunas-gray-light">
              {chosen.map(it => (
                <li key={it.itemId} className="py-5">
                  <ItemLine it={it} />
                  <span className="mt-1 block text-xs text-enunas-gray-dark">{withdrawalCopy.status[it.status]}</span>
                </li>
              ))}
            </ul>
            {note.trim() && (
              <div>
                <p className="text-xs uppercase tracking-[0.12em] text-enunas-gray-medium mb-1">{page.noteLabel}</p>
                <p className="text-sm text-enunas-gray-dark whitespace-pre-wrap break-words">{note.trim()}</p>
              </div>
            )}
            {errorEl}
            <PrimaryButton type="button" disabled={submitting || selected.length === 0} onClick={confirm}>
              {submitting ? page.waiting : withdrawalCopy.labels.confirm}
            </PrimaryButton>
            <button type="button" disabled={submitting} onClick={() => { setError(null); setStep('items') }} className={linkButtonClass}>{page.back}</button>
          </div>
        )}

        {step === 'done' && receipt && (() => {
          const { returning, recorded } = receiptGroups(chosen, receipt)
          return (
            <div className="space-y-8">
              <p className="text-sm text-enunas-gray-dark leading-relaxed">
                {page.orderLabel} {receipt.orderNumber} · {formatReceivedAt(receipt.receivedAt)}
              </p>
              {returning.length > 0 && (
                <section className="space-y-3">
                  <p className="text-sm text-enunas-gray-dark leading-relaxed">
                    {withdrawalCopy.groups.returning.replace('{returnNumbers}', receipt.returnNumbers.join(', '))}
                  </p>
                  <ul className="divide-y divide-enunas-gray-light border-y border-enunas-gray-light">
                    {returning.map(it => (
                      <li key={it.itemId} className="py-4"><ItemLine it={it} /></li>
                    ))}
                  </ul>
                </section>
              )}
              {recorded.length > 0 && (
                <section className="space-y-3">
                  <p className="text-sm text-enunas-gray-dark leading-relaxed">{withdrawalCopy.groups.recorded}</p>
                  <ul className="divide-y divide-enunas-gray-light border-y border-enunas-gray-light">
                    {recorded.map(it => (
                      <li key={it.itemId} className="py-4">
                        <ItemLine it={it} />
                        <span className="mt-1 block text-xs text-enunas-gray-dark">{withdrawalCopy.status[it.status]}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <p className="text-sm text-enunas-gray-medium leading-relaxed">{page.confirmationMail}</p>
            </div>
          )
        })()}
      </div>
    </main>
  )
}

export default function WiderrufPage() {
  return (
    <>
      <Navbar />
      <Suspense fallback={null}>
        <WithdrawalFlow />
      </Suspense>
      <Footer />
    </>
  )
}
