"use client"

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useCart } from '@/app/context/CartContext'
import { productApi } from '@/lib/api'
import { cardQuickAdd } from '@/lib/cardQuickAdd'
import { quickAdd, type QuickAddResult } from '@/lib/quickAdd'
import type { ApiProduct } from '@/types/api'

const ADDED_FEEDBACK_MS = 2000
const OPEN_MS = 10_000

/**
 * "+" for a product card: it opens the sizes on the bottom of the card's photo, and a tap on a size adds it. Must sit inside the
 * card's `relative` box, outside its link.
 */
export default function CardQuickAdd({ product, href }: { product: ApiProduct; href: string }) {
  const { cartItems, addToCart } = useCart()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<QuickAddResult['status'] | null>(null)
  // A ref, not just state: a second tap can land before the re-render disables the button.
  const busy = useRef(false)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (result !== 'added') return
    const timer = window.setTimeout(() => setResult(null), ADDED_FEEDBACK_MS)
    return () => window.clearTimeout(timer)
  }, [result])

  useEffect(() => {
    if (!open) return
    panel.current?.focus()
    // No close button: the sizes go away on their own.
    const timer = window.setTimeout(() => setOpen(false), OPEN_MS)
    const onOutside = (e: PointerEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onOutside)
    return () => { window.clearTimeout(timer); document.removeEventListener('pointerdown', onOutside) }
  }, [open])

  const offer = cardQuickAdd(product, href)
  if (!offer) return null
  const { colour, sizes } = offer

  async function add(size: string) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setResult(null)
    const outcome = await quickAdd({
      product, colour, size, cartItems,
      getListings: id => productApi.getListings(id),
      addToCart,
    })
    busy.current = false
    setPending(false)
    setResult(outcome.status)
    if (outcome.status === 'added') setOpen(false)
  }

  const added = result === 'added'
  const message =
    result === 'atLimit' ? 'Maximale Menge im Warenkorb'
    : result === 'login' ? <Link href="/account" className="underline">Zum Hinzufügen bitte anmelden</Link>
    : result === 'failed' ? <>Hat nicht geklappt. <Link href={href} className="underline">Zum Produkt</Link></>
    : null

  return (
    <div className="font-league-spartan">
      {/* Same box as the card's 3/4 photo: the "+" and the size panel sit on the photo. */}
      <div className={`pointer-events-none absolute inset-x-0 top-0 z-20 flex aspect-[3/4] flex-col justify-end overflow-hidden ${open ? '' : 'mix-blend-difference'}`}>
        {open ? (
          <div
            ref={panel}
            role="group"
            aria-label={`Größe für ${product.name}`}
            tabIndex={-1}
            onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}
            className="card-quick-panel pointer-events-auto absolute inset-x-1.5 bottom-1.5 flex h-8 items-stretch bg-[rgba(245,245,240,0.8)] shadow-[0_2px_10px_rgba(10,10,10,0.14)] backdrop-blur-xl outline-none"
          >
            {/* The two slightly purple hairlines, as on the order summary. */}
            <span aria-hidden className="absolute left-0 top-[3px] h-px w-full bg-enunas-purple/30" />
            <span aria-hidden className="absolute bottom-[3px] left-0 h-px w-full bg-enunas-purple/30" />
            {message ? (
              <p className="flex w-full items-center justify-center px-2 text-center text-[10px] leading-none text-enunas-black" aria-live="polite">{message}</p>
            ) : (
              <div className="flex w-full items-stretch justify-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {sizes.map(({ size, unavailable }) => (
                  <button
                    key={size}
                    type="button"
                    disabled={unavailable || pending}
                    aria-label={unavailable ? `${size}, ausverkauft` : undefined}
                    onClick={() => add(size)}
                    className={`shrink-0 px-2.5 text-[11px] tracking-[0.06em] transition-colors duration-200 ease-out-quart ${
                      unavailable
                        ? 'text-enunas-gray-medium line-through cursor-not-allowed'
                        : 'text-enunas-black cursor-pointer hover:bg-white/50 hover:text-enunas-purple'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Bottom counterpart of the card's heart: same inset and icon size, but a bare icon that turns white on dark photos and black on light ones. */
          <button
            type="button"
            aria-label={`${product.name} schnell hinzufügen`}
            onClick={() => { setResult(null); setOpen(true) }}
            className="pointer-events-auto absolute bottom-1.5 right-1.5 flex h-8 w-8 items-center justify-center text-white cursor-pointer"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d={added ? 'M4 13l5 5L20 6' : 'M12 4v16M4 12h16'} />
            </svg>
          </button>
        )}
      </div>
      <span className="sr-only" role="status">{added ? `${product.name} wurde zum Warenkorb hinzugefügt` : ''}</span>
    </div>
  )
}
