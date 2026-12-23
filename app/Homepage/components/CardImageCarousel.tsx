'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import Image from 'next/image'

// `hover-lg:` = large screens that can hover (globals.css). They get arrows; everything else swipes.
// The purple line is always there on the others and appears on hover on large screens.
const IMAGE_CLASS = 'object-cover transition-transform duration-800 ease-out-expo group-hover:scale-105'

/**
 * The photo of a product card. One photo renders as before. Several photos sit in one scroll-snap
 * track, so a swipe is plain native scrolling: large hover screens step with "<" / ">", the others
 * show a purple line that follows the current photo. Fills its (relative) parent; must sit inside
 * the card's `group`.
 */
export default function CardImageCarousel({ images, alt, sizes }: { images: string[]; alt: string; sizes: string }) {
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  // Nothing beyond the cover is fetched until the card is hovered or touched, or, on screens
  // without hover, scrolls into view; then only one photo ahead. Otherwise every card of a listing
  // would download all of its photos.
  const [armed, setArmed] = useState(false)
  // A reached photo loads its neighbours too, and all stay loaded. Going round from the first to the
  // last photo therefore skips the ones in between.
  const [reached, setReached] = useState<number[]>([0])
  const count = images.length

  useEffect(() => {
    const el = track.current
    if (armed || !el || typeof IntersectionObserver === 'undefined' || window.matchMedia?.('(hover: hover)').matches !== false) return
    const seen = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) setArmed(true)
    })
    seen.observe(el)
    return () => seen.disconnect()
  }, [armed, count])

  if (count === 0) return null
  if (count === 1) {
    return <Image className={IMAGE_CLASS} src={images[0]} alt={alt} fill sizes={sizes} />
  }

  function onScroll() {
    const el = track.current
    if (!el || !el.clientWidth) return
    const next = Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)))
    setIndex(next)
    reach(next)
  }

  function reach(i: number) {
    setReached(r => (r.includes(i) ? r : [...r, i]))
  }

  function step(direction: 1 | -1, e: MouseEvent) {
    // The arrows sit inside the card's link: stepping must not open the product.
    e.preventDefault()
    e.stopPropagation()
    const el = track.current
    if (!el) return
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const next = index + direction
    const target = (next + count) % count
    // Going round jumps: a smooth scroll would race back through every photo.
    el.scrollTo({ left: target * el.clientWidth, behavior: calm || target !== next ? 'auto' : 'smooth' })
  }

  const arrow = 'hidden hover-lg:flex absolute top-1/2 -translate-y-1/2 h-10 w-9 items-center justify-center text-white mix-blend-difference opacity-0 group-hover:opacity-100 transition-opacity duration-300 ease-out-quart cursor-pointer'

  return (
    <>
      <div
        ref={track}
        data-carousel-track
        onScroll={onScroll}
        onPointerEnter={() => setArmed(true)}
        className="absolute inset-0 flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {images.map((src, i) => (
          <div key={src} className="relative h-full w-full shrink-0 snap-start snap-always overflow-hidden">
            {(i === 0 || (armed && reached.some(r => Math.abs(i - r) <= 1))) && (
              <Image className={IMAGE_CLASS} src={src} alt={i === 0 ? alt : ''} fill sizes={sizes} draggable={false} />
            )}
          </div>
        ))}
      </div>

      <button
        type="button"
        aria-label="Vorheriges Bild"
        onPointerEnter={() => {
          setArmed(true)
          // On the first photo "<" leads to the last one: have it ready before the click.
          if (index === 0) reach(count - 1)
        }}
        onClick={e => step(-1, e)}
        className={arrow + ' left-1'}
      >
        <Chevron flip />
      </button>
      <button type="button" aria-label="Nächstes Bild" onPointerEnter={() => setArmed(true)} onClick={e => step(1, e)} className={arrow + ' right-1'}>
        <Chevron />
      </button>

      <div
        role="img"
        aria-label={`Bild ${index + 1} von ${count}`}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden transition-opacity duration-300 ease-out-quart hover-lg:opacity-0 hover-lg:group-hover:opacity-100"
      >
        <span
          className="block h-full bg-enunas-purple transition-transform duration-300 ease-out-quart motion-reduce:transition-none"
          style={{ width: `${100 / count}%`, transform: `translateX(${index * 100}%)` }}
        />
      </div>
    </>
  )
}

function Chevron({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      className={`h-5 w-5 ${flip ? '-scale-x-100' : ''}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M9 5l7 7-7 7" />
    </svg>
  )
}
