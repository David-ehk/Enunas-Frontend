'use client'

import { useState } from 'react'
import { adminApi } from '@/lib/api'
import type { AdminBrand } from '@/types/api'
import { vatCheckOutcome, vatNoticeText } from '@/lib/vatCheck'
import { formatReceivedAt } from '@/lib/withdrawal'

export type VatPatch = Pick<AdminBrand, 'vatIdVerifiedAt' | 'vatIdVerificationResult'>

export default function BrandVatCheck({ brand, onUpdated }: { brand: AdminBrand; onUpdated: (brandId: string, patch: VatPatch) => void }) {
  const [verifying, setVerifying] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  async function verify() {
    if (verifying) return
    const before = brand.vatIdVerifiedAt
    setVerifying(true)
    setNotice(null)
    let result: AdminBrand | Error
    try {
      result = await adminApi.brands.verifyVatId(brand.id)
    } catch (err) {
      result = err instanceof Error ? err : new Error('unknown')
    }
    if (!(result instanceof Error)) {
      // Merge only the VAT fields: the response may lack fields held locally (bank data, shipping profile).
      onUpdated(brand.id, { vatIdVerifiedAt: result.vatIdVerifiedAt, vatIdVerificationResult: result.vatIdVerificationResult })
    }
    setNotice(vatNoticeText(vatCheckOutcome(before, result)))
    setVerifying(false)
  }

  return (
    <div>
      <p className="text-[10px] uppercase tracking-[0.10em] text-[#9B9B9B] font-medium mb-1"
        style={{ fontFamily: 'var(--font-league-spartan)' }}>USt-IdNr.-Prüfung</p>
      <p className="text-[12px] text-[#0A0A0A] mb-2">
        {brand.vatIdVerifiedAt ? `Zuletzt geprüft: ${formatReceivedAt(brand.vatIdVerifiedAt)}` : 'Noch nicht geprüft'}
      </p>
      <button
        onClick={verify}
        disabled={verifying}
        className="h-7 px-3.5 rounded-lg text-[11px] font-medium text-[#370E4D] border border-[#370E4D] hover:bg-[#370E4D] hover:text-white transition-all duration-200 disabled:opacity-50 inline-flex items-center gap-2"
        style={{ fontFamily: 'var(--font-league-spartan)' }}
      >
        {verifying && (
          <span aria-hidden className="inline-block w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin motion-reduce:animate-none" />
        )}
        {verifying ? 'Prüfe …' : 'USt-IdNr. prüfen'}
      </button>
      {notice && <p role="status" className="text-[11px] text-[#7A5C1E] mt-2">{notice}</p>}
      {brand.vatIdVerificationResult && (
        <details className="mt-2">
          <summary className="text-[11px] text-[#6B6B6B] cursor-pointer">Rohantwort</summary>
          <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] text-[#2D2D2D] bg-[#F5F5F0] p-2 rounded">{brand.vatIdVerificationResult}</pre>
        </details>
      )}
    </div>
  )
}
