'use client'

import { useState } from 'react'
import { discountsApi, FetchError } from '@/lib/api'
import type { DiscountResponse } from '@/types/api'
import { ActionDialog } from './shared'

export function RowAction({
  onClick, disabled, variant, children, title,
}: {
  onClick: () => void
  disabled?: boolean
  variant: 'danger' | 'success' | 'ghost'
  children: React.ReactNode
  title?: string
}) {
  const styles = {
    danger:  'border-[#8B1E3F]/25 text-[#8B1E3F] hover:bg-[#8B1E3F] hover:text-white hover:border-[#8B1E3F]',
    success: 'border-[#1A5A3C]/25 text-[#1A5A3C] hover:bg-[#1A5A3C] hover:text-white hover:border-[#1A5A3C]',
    ghost:   'border-[#E8E8E8] text-[#6B6B6B] hover:bg-[#F5F5F0] hover:text-[#2D2D2D]',
  }
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[12px] font-medium border transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed ${styles[variant]}`}
      style={{ fontFamily: 'var(--font-league-spartan)' }}
    >
      {children}
    </button>
  )
}

/** What the admin can decide on a brand's code: approve, reject with a reason, block. */
export default function DiscountActions({ discount, onDecided, onOutdated }: {
  discount: DiscountResponse
  onDecided: (answer: DiscountResponse) => void
  /** The backend refused because the code or its brand is no longer as shown. */
  onOutdated: () => void
}) {
  const [acting, setActing] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)

  const { id, code, version, approvalStatus } = discount
  // A backend without approval has none of these requests.
  if (version === undefined) return null

  async function decide(request: () => Promise<DiscountResponse>) {
    setActing(true)
    try {
      const answer = await request()
      setRejecting(false)
      onDecided(answer)
    } catch (err) {
      alert(err instanceof FetchError
        ? err.message
        : 'Keine Antwort vom Server. Bitte lade die Seite neu und prüfe den Code.')
      if (err instanceof FetchError && err.status === 409) onOutdated()
    } finally {
      setActing(false)
    }
  }

  function approve(seenVersion: number) {
    if (!confirm(`Code „${code}“ wirklich freigeben?`)) return
    decide(() => discountsApi.admin.approve(id, seenVersion))
  }

  function block() {
    if (!confirm(`Code „${code}“ wirklich sperren?`)) return
    decide(() => discountsApi.admin.block(id))
  }

  function openReject() {
    setReason('')
    setReasonError(null)
    setRejecting(true)
  }

  function reject(seenVersion: number) {
    const text = reason.trim()
    if (!text) return setReasonError('Bitte einen Grund angeben.')
    if (/[<>]/.test(text)) return setReasonError('Bitte ohne die Zeichen < und > schreiben.')
    setReasonError(null)
    decide(() => discountsApi.admin.reject(id, seenVersion, text))
  }

  return (
    <>
      {approvalStatus !== 'APPROVED' && (
        <RowAction variant="success" disabled={acting} onClick={() => approve(version)}>Freigeben</RowAction>
      )}
      {approvalStatus === 'WAITING' && (
        <RowAction variant="danger" disabled={acting} onClick={openReject}>Ablehnen</RowAction>
      )}
      {approvalStatus !== 'BLOCKED' && (
        <RowAction variant="danger" disabled={acting} onClick={block}>Sperren</RowAction>
      )}

      {rejecting && (
        <ActionDialog
          eyebrow="Rabattcode ablehnen"
          orderLabel={code}
          error={reasonError}
          submitLabel="Code ablehnen"
          busyLabel="Wird abgelehnt…"
          submitting={acting}
          submitColor="#8B1E3F"
          onSubmit={() => reject(version)}
          onClose={() => setRejecting(false)}
        >
          <label className="block text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            Grund
            <textarea
              value={reason}
              onChange={e => setReason(e.target.value)}
              maxLength={1000}
              rows={3}
              className="mt-1 w-full text-[13px] text-[#0A0A0A] border border-[#E8E8E8] px-2.5 py-2 focus:outline-none focus:border-[#370E4D]/50 resize-none"
            />
          </label>
        </ActionDialog>
      )}
    </>
  )
}
