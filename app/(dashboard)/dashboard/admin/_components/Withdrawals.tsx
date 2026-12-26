'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { withdrawalApi, type AdminWithdrawal } from '@/lib/api/modules/withdrawalApi'
import { formatReceivedAt, refundErrorText, adminItemStatusText, refundDueDate, refundGroups, type RefundGroup } from '@/lib/withdrawal'
import { withdrawalCopy } from '@/lib/withdrawalCopy'
import { FetchError } from '@/lib/api'
import { PageHeader, SectionCard, EmptyState, Loader, ActionDialog, TH, TD } from './shared'

const FONT = { fontFamily: 'var(--font-league-spartan)' }

export default function Withdrawals() {
  // null until the list was loaded once
  const [loadedRows, setRows] = useState<AdminWithdrawal[] | null>(null)
  const rows = loadedRows ?? []
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<{ row: AdminWithdrawal; group: RefundGroup } | null>(null)
  const [busy, setBusy] = useState(false)
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({})
  const pageRef = useRef(0)

  // Reloads pages 0..upTo so a reload keeps what the admin already scrolled through.
  const load = useCallback(async (upTo = 0) => {
    setLoadError(null)
    try {
      const all: AdminWithdrawal[] = []
      let pages = 0
      for (let p = 0; p <= upTo; p++) {
        const res = await withdrawalApi.adminList(p)
        all.push(...res.content)
        pages = res.totalPages
        if (p >= pages - 1) { upTo = p; break }
      }
      setRows(all)
      setTotalPages(pages)
      setPage(upTo)
      pageRef.current = upTo
    } catch (err) {
      setLoadError(err instanceof FetchError ? err.message : withdrawalCopy.errors.generic)
    }
  }, [])

  // Initial data load on mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(0).finally(() => setLoading(false)) }, [load])

  async function loadMore() {
    setLoadingMore(true)
    try {
      const next = page + 1
      const res = await withdrawalApi.adminList(next)
      setRows(prev => [...(prev ?? []), ...res.content])
      setTotalPages(res.totalPages)
      setPage(next)
      pageRef.current = next
    } catch (err) {
      setLoadError(err instanceof FetchError ? err.message : withdrawalCopy.errors.generic)
    } finally {
      setLoadingMore(false)
    }
  }

  async function refund() {
    if (!confirm) return
    const { row: { declarationId: id }, group: { itemIds, answered } } = confirm
    setBusy(true)
    try {
      const updated = await withdrawalApi.adminRefund(id, itemIds, !answered)
      setRows(prev => prev && prev.map(r => (r.declarationId === id ? updated : r)))
      setRowErrors(e => ({ ...e, [id]: '' }))
      setConfirm(null)
    } catch (err) {
      const text = refundErrorText(err)
      setConfirm(null)
      setRowErrors(e => ({ ...e, [id]: text }))
      // 404: the row is gone. Anything else: the state changed, so show it fresh.
      await load(pageRef.current)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Loader />

  const openCount = rows.filter(r => r.refundOpen || r.items.some(it => it.refundUnclear)).length

  return (
    <div className="space-y-4">
      <PageHeader
        title="Widerrufe"
        sub="Erklärungen nach dem Widerrufsformular. Von der Marke bestätigte Erstattungen sind hervorgehoben."
      />

      {loadError && (
        <div className="flex items-center justify-between gap-4 px-4 py-3 border border-[#8B1E3F]/30 bg-[#8B1E3F]/5">
          <p className="text-[13px]" style={{ ...FONT, color: '#8B1E3F' }}>{loadError}</p>
          <button
            onClick={() => load(pageRef.current)}
            className="text-[12px] underline underline-offset-4"
            style={{ ...FONT, color: '#8B1E3F' }}
          >
            Erneut laden
          </button>
        </div>
      )}

      <SectionCard title="Widerrufe" count={loadedRows?.length}>
        {!loadedRows ? (
          loadError ? <EmptyState message="Widerrufe konnten nicht geladen werden." /> : <Loader />
        ) : rows.length === 0 ? (
          <EmptyState message="Keine Widerrufe" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full" style={FONT}>
              <thead>
                <tr>
                  <TH>Eingang</TH>
                  <TH>Bestellung</TH>
                  <TH>E-Mail</TH>
                  <TH>Artikel</TH>
                  <TH>Notiz</TH>
                  <TH />
                </tr>
              </thead>
              <tbody>
                {rows.map(r => {
                  const groups = refundGroups(r.items)
                  return (
                    <tr
                      key={r.declarationId}
                      className="border-t border-[#F0F0EB] align-top"
                      style={groups.some(g => g.answered) ? { background: '#FFF7ED' } : undefined}
                    >
                      <TD className="whitespace-nowrap text-[13px]">
                        {formatReceivedAt(r.receivedAt)}
                        {(groups.length > 0 || r.items.some(it => it.refundUnclear)) && (
                          <span className="block text-[12px]" style={{ color: '#6B6B6B' }}>
                            {withdrawalCopy.admin.refundDue.replace('{date}', refundDueDate(r.receivedAt))}
                          </span>
                        )}
                      </TD>
                      <TD className="whitespace-nowrap font-medium">{r.orderNumber}</TD>
                      <TD className="text-[13px]">{r.email}</TD>
                      <TD>
                        <ul className="space-y-1.5">
                          {r.items.map(it => (
                            <li key={it.itemId} className="text-[13px] leading-[1.5]" style={{ color: '#2D2D2D' }}>
                              {it.quantity > 1 ? `${it.quantity} × ` : ''}{it.productName}
                              <span style={{ color: '#6B6B6B' }}>
                                {` · ${it.brandName}`}
                                {(it.size || it.color) ? ` · ${[it.color, it.size].filter(Boolean).join(' / ')}` : ''}
                              </span>
                              <span className="block text-[12px]" style={{ color: '#6B6B6B' }}>{adminItemStatusText(it)}</span>
                            </li>
                          ))}
                        </ul>
                      </TD>
                      <TD className="text-[13px] max-w-[220px]">
                        {r.note ? r.note : <span style={{ color: '#767676' }}>—</span>}
                      </TD>
                      <TD>
                        {groups.length > 0 && (
                          <div className="space-y-2">
                            {groups.map(g => (
                              <div key={g.key}>
                                <span className="block text-[12px] mb-1" style={{ color: '#6B6B6B' }}>{g.brandName}</span>
                                <button
                                  onClick={() => setConfirm({ row: r, group: g })}
                                  aria-label={`Erstatten: ${g.brandName}`}
                                  disabled={busy}
                                  className={`inline-flex items-center h-8 px-3 text-[12px] font-medium border border-[#370E4D] transition-all duration-200 ease-out-quart disabled:opacity-40 ${g.answered
                                    ? 'bg-[#370E4D] text-white hover:bg-[#4A1566]'
                                    : 'text-[#370E4D] hover:bg-[#370E4D] hover:text-white'}`}
                                >
                                  Erstatten
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                        {rowErrors[r.declarationId] && (
                          <p className="text-[12px] mt-2 leading-[1.5] max-w-[220px]" style={{ color: '#8B1E3F' }}>
                            {rowErrors[r.declarationId]}
                          </p>
                        )}
                      </TD>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {page < totalPages - 1 && (
        <div className="flex justify-center">
          <button
            onClick={loadMore}
            disabled={loadingMore}
            className="h-9 px-5 text-[13px] border border-[#E8E8E8] text-[#6B6B6B] hover:bg-[#F5F5F0] transition-all duration-200 disabled:opacity-40"
            style={FONT}
          >
            {loadingMore ? 'Wird geladen…' : 'Mehr laden'}
          </button>
        </div>
      )}

      {openCount > 0 && (
        <p className="text-[12px]" style={{ ...FONT, color: '#6B6B6B' }}>
          {openCount} Widerruf{openCount > 1 ? 'e' : ''} mit offener Erstattung.
        </p>
      )}

      {confirm && (
        <ActionDialog
          eyebrow="Widerruf erstatten"
          orderLabel={`${confirm.row.orderNumber} · ${confirm.group.brandName}`}
          submitLabel="Erstatten"
          busyLabel="Wird an Mollie gesendet…"
          submitting={busy}
          submitColor={confirm.group.answered ? '#370E4D' : '#7A5C1E'}
          onSubmit={refund}
          onClose={() => setConfirm(null)}
        >
          <p className="text-[14px] leading-[1.6]" style={{ ...FONT, color: '#2D2D2D' }}>
            {confirm.group.answered ? withdrawalCopy.admin.refundConfirmAnswered : withdrawalCopy.admin.refundConfirmUnanswered}
          </p>
        </ActionDialog>
      )}
    </div>
  )
}
