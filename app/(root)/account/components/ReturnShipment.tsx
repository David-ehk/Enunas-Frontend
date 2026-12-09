'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { FetchError } from '@/lib/api'
import { returnsApi } from '@/lib/api/modules/returnsApi'
import {
  RETURN_CARRIERS, buildReturnShipment, customerCanEditShipment, isPostageReimbursable,
} from '@/lib/returnShipment'
import type { ApiOrder, ReturnWithOrder } from '@/types/api'

const LABEL = 'font-league-spartan text-[11px] text-enunas-gray-medium mb-1 block'
// 16px on phones so iOS does not zoom the page when the field gets focus.
const FIELD = 'w-full border border-enunas-gray-light px-3 py-2 font-league-spartan text-base md:text-sm text-enunas-black bg-white focus:outline-none focus:border-enunas-purple transition-colors duration-200'

/** Carrier picker in the shop's Catalogue/Sortieren menu style instead of a native select. */
function CarrierSelect({
  id, labelId, value, onChange,
}: {
  id: string
  labelId: string
  value: string
  onChange: (carrier: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [hovered, setHovered] = useState<number | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const selected = RETURN_CARRIERS.findIndex((c) => c === value)
  const highlight = hovered ?? selected

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); triggerRef.current?.focus() }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function openAndFocus(index: number) {
    setOpen(true)
    // Wait for the panel to drop `inert` before moving focus into it.
    requestAnimationFrame(() => itemRefs.current[index]?.focus())
  }

  function onItemKey(e: React.KeyboardEvent, i: number) {
    const last = RETURN_CARRIERS.length - 1
    const next = e.key === 'ArrowDown' ? Math.min(i + 1, last)
      : e.key === 'ArrowUp' ? Math.max(i - 1, 0)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : null
    if (next == null) return
    e.preventDefault()
    itemRefs.current[next]?.focus()
  }

  function pick(carrier: string) {
    onChange(carrier)
    setHovered(null)
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div ref={ref} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${labelId} ${id}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            openAndFocus(selected >= 0 ? selected : 0)
          }
        }}
        className={cn(
          'w-full flex items-center justify-between gap-3 border bg-white px-3 py-2 text-left',
          'font-league-spartan text-base md:text-sm transition-colors duration-200 ease-out-expo',
          'focus:outline-none focus-visible:border-enunas-purple',
          open ? 'border-enunas-purple' : 'border-enunas-gray-light hover:border-enunas-gray-medium',
          value ? 'text-enunas-black' : 'text-enunas-gray-medium',
        )}
      >
        <span>{value || 'Bitte wählen'}</span>
        <svg
          width="8" height="6" viewBox="0 0 8 6" fill="none" aria-hidden
          className="shrink-0 transition-transform duration-300 ease-out-expo"
          style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
        >
          <path d="M0 0C0 0 3.83 6 3.94 6C4.17 6 8 0 8 0H0Z" fill={open ? '#370E4D' : '#6B6B6B'} />
        </svg>
      </button>

      <div
        role="listbox"
        aria-labelledby={labelId}
        className="catalogue-menu"
        data-open={open}
        data-direction="down"
        inert={!open}
        onMouseLeave={() => setHovered(null)}
        style={{ top: 'calc(100% + 6px)', left: 0, right: 0 }}
      >
        <span
          aria-hidden
          className="catalogue-menu-highlight"
          style={{
            opacity: open && highlight >= 0 ? 1 : 0,
            transform: `translateY(calc(${Math.max(highlight, 0)} * var(--catalogue-row)))`,
            color: '#370E4D',
          }}
        />
        {RETURN_CARRIERS.map((c, i) => (
          <button
            key={c}
            ref={(el) => { itemRefs.current[i] = el }}
            type="button"
            role="option"
            aria-selected={value === c}
            aria-current={value === c ? 'true' : undefined}
            onClick={() => pick(c)}
            onKeyDown={(e) => onItemKey(e, i)}
            onMouseEnter={() => setHovered(i)}
            onFocus={() => setHovered(i)}
            onBlur={() => setHovered(null)}
            className="catalogue-menu-item"
            data-highlighted={highlight === i}
            style={{ transitionDelay: open ? `${i * 35}ms` : '0ms' }}
          >
            {c}
          </button>
        ))}
      </div>
    </div>
  )
}

function formatEuro(amount: number): string {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(amount)
}

/** Carrier + tracking number of the customer's return parcel; for faulty goods also the postage paid. */
export default function ReturnShipment({
  r, onUpdated, focus = false,
}: {
  r: ReturnWithOrder
  onUpdated: (updated: ApiOrder) => void
  /** Arrived from the overview reminder: start with the form open and scrolled into view. */
  focus?: boolean
}) {
  const saved = Boolean(r.customerTrackingNumber)
  const editable = customerCanEditShipment(r)
  const postageEligible = isPostageReimbursable(r.reason)

  const [editing, setEditing] = useState(focus && editable && !saved)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!focus) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    formRef.current?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
  }, [focus])
  const [carrier, setCarrier] = useState(r.customerCarrier ?? '')
  const [trackingNumber, setTrackingNumber] = useState(r.customerTrackingNumber ?? '')
  const [postageCost, setPostageCost] = useState(
    r.customerPostageCost != null ? String(r.customerPostageCost).replace('.', ',') : '',
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!saved && !editable) return null

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const result = buildReturnShipment({ carrier, trackingNumber, postageCost, reason: r.reason })
    if (!result.ok) { setError(result.error); return }
    setSaving(true)
    setError(null)
    try {
      onUpdated(await returnsApi.updateShipment(r.orderId, r.returnNumber, result.dto))
      setEditing(false)
    } catch (err) {
      setError(err instanceof FetchError && err.status === 409
        ? 'Die Sendungsnummer kann nicht mehr geändert werden — die Retoure ist bereits abgeschlossen.'
        : 'Sendungsnummer konnte nicht gespeichert werden. Bitte später erneut versuchen.')
    } finally {
      setSaving(false)
    }
  }

  if (saved && !editing) {
    return (
      <div className="font-league-spartan text-xs text-enunas-gray-dark leading-relaxed">
        <p>
          Rücksendung mit {r.customerCarrier} · <span className="font-mono text-enunas-black">{r.customerTrackingNumber}</span>
          {r.customerPostageCost != null && <> · Versandkosten {formatEuro(r.customerPostageCost)}</>}
        </p>
        {editable && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-1 text-[11px] tracking-[0.2em] uppercase text-enunas-gray-medium hover:text-enunas-black transition-colors duration-300"
          >
            Ändern
          </button>
        )}
      </div>
    )
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="font-league-spartan text-[11px] tracking-[0.2em] uppercase text-enunas-purple hover:text-enunas-purple-light transition-colors duration-300"
      >
        Sendungsnummer eintragen
      </button>
    )
  }

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-3 pt-1">
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <span id={`carrier-label-${r.returnNumber}`} className={LABEL}>Versanddienst *</span>
          <CarrierSelect
            id={`carrier-${r.returnNumber}`}
            labelId={`carrier-label-${r.returnNumber}`}
            value={carrier}
            onChange={setCarrier}
          />
        </div>
        <div>
          <label htmlFor={`tracking-${r.returnNumber}`} className={LABEL}>Sendungsnummer *</label>
          <input
            id={`tracking-${r.returnNumber}`}
            value={trackingNumber}
            onChange={(e) => setTrackingNumber(e.target.value)}
            maxLength={80}
            autoComplete="off"
            className={FIELD}
          />
        </div>
      </div>
      {postageEligible && (
        <div className="md:w-1/2 md:pr-1.5">
          <label htmlFor={`postage-${r.returnNumber}`} className={LABEL}>Bezahlte Versandkosten in € (optional)</label>
          <input
            id={`postage-${r.returnNumber}`}
            value={postageCost}
            onChange={(e) => setPostageCost(e.target.value)}
            inputMode="decimal"
            placeholder="z. B. 5,49"
            className={FIELD}
          />
          <p className="font-league-spartan text-[11px] text-enunas-gray-medium mt-1 leading-relaxed">
            Bei beschädigter, defekter oder abweichender Ware erstatten wir dir die Rücksendekosten.
          </p>
        </div>
      )}
      {error && <p className="font-league-spartan text-xs text-enunas-error">{error}</p>}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={saving}
          className="font-league-spartan text-[11px] tracking-[0.15em] uppercase px-5 py-2.5 bg-enunas-purple text-white hover:bg-enunas-purple-light disabled:opacity-50 transition-colors duration-200"
        >
          {saving ? 'Wird gespeichert …' : 'Speichern'}
        </button>
        <button
          type="button"
          onClick={() => { setEditing(false); setError(null) }}
          className="font-league-spartan text-[11px] tracking-[0.15em] uppercase px-5 py-2.5 border border-enunas-gray-light text-enunas-gray-medium hover:text-enunas-black hover:border-enunas-black transition-colors duration-200"
        >
          Abbrechen
        </button>
      </div>
    </form>
  )
}
