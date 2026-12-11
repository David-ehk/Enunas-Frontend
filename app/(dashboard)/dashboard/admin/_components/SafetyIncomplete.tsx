'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { adminApi, FetchError } from '@/lib/api'
import type { SafetyIncompleteRow } from '@/types/api'
import { safetyFieldLabel } from '@/lib/productSafetyForm'
import { groupIncompleteByBrand } from '@/lib/safetyIncomplete'
import { formatReceivedAt } from '@/lib/withdrawal'
import { SectionCard, EmptyState, Loader, TH, TD, TableRow } from './shared'

const font = { fontFamily: 'var(--font-league-spartan)' } as const

export default function SafetyIncomplete() {
  const [rows, setRows] = useState<SafetyIncompleteRow[] | null>(null)
  const [loadErr, setLoadErr] = useState(false)
  const [sending, setSending] = useState<number | null>(null)
  const [errors, setErrors] = useState<Record<number, string>>({})

  const load = useCallback(async () => {
    try {
      setRows(await adminApi.products.safetyIncomplete())
      setLoadErr(false)
    } catch {
      setLoadErr(true)
      setRows([])
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const groups = useMemo(() => groupIncompleteByBrand(rows ?? []), [rows])

  async function remind(brandId: number) {
    setSending(brandId)
    setErrors(e => { const n = { ...e }; delete n[brandId]; return n })
    try {
      await adminApi.brands.safetyReminder(brandId)
      await load()
    } catch (e) {
      const msg = e instanceof FetchError && e.status === 409
        ? 'Marke hat keine unvollständigen Produkte.'
        : 'Erinnerung konnte nicht gesendet werden.'
      setErrors(prev => ({ ...prev, [brandId]: msg }))
    } finally {
      setSending(null)
    }
  }

  return (
    <SectionCard title="Produktsicherheit unvollständig" count={rows?.length ?? 0}>
      {rows === null ? <Loader /> : loadErr ? (
        <EmptyState message="Liste konnte nicht geladen werden." />
      ) : groups.length === 0 ? (
        <EmptyState message="Keine Produkte mit unvollständigen Sicherheitsangaben." />
      ) : (
        <div className="divide-y divide-[#F0F0EB]">
          {groups.map(g => (
            <div key={g.brandId} className="px-5 py-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div>
                  <p className="text-[13px] font-semibold text-[#0A0A0A]" style={font}>{g.brandName}</p>
                  <p className="text-[11px] text-[#6B6B6B]" style={font}>
                    {g.reminderSentAt ? `Letzte Erinnerung: ${formatReceivedAt(g.reminderSentAt)}` : 'noch nicht erinnert'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {errors[g.brandId] && <span className="text-[11px] text-[#8B1E3F]" style={font}>{errors[g.brandId]}</span>}
                  <button
                    onClick={() => remind(g.brandId)}
                    disabled={sending === g.brandId}
                    className="h-8 px-4 text-[11px] font-medium text-white transition-all duration-200 disabled:opacity-40"
                    style={{ ...font, background: '#370E4D' }}
                  >
                    {sending === g.brandId ? 'Sendet…' : 'Erinnerung senden'}
                  </button>
                </div>
              </div>
              <table className="w-full">
                <thead>
                  <tr><TH>Produkt</TH><TH>Fehlende Angaben</TH></tr>
                </thead>
                <tbody>
                  {g.products.map(p => (
                    <TableRow key={p.productId}>
                      <TD>{p.productName}</TD>
                      <TD className="text-[#6B6B6B]">
                        {p.missingFields.map(f => safetyFieldLabel(f)).join(', ')}
                      </TD>
                    </TableRow>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  )
}
