'use client'

import { useState, type ReactNode } from 'react'

/** A small circled "i" that opens a short explanation above it. Click rather than hover, so it works on touch. */
export default function InfoHint({ label, children, align = 'center' }: { label: string; children: ReactNode; align?: 'start' | 'center' }) {
  const [open, setOpen] = useState(false)
  return (
    <span
      className="relative inline-block align-[3px] ml-0.5"
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
      onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}
    >
      {/* Drawn, not typed, so it sits centred in any font. The ::before widens the tap target. */}
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className={`relative flex rounded-full cursor-pointer transition-colors duration-300 ease-out-expo before:absolute before:-inset-2 hover:text-enunas-purple focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple ${open ? 'text-enunas-purple' : 'text-enunas-gray-medium'}`}
      >
        <svg width="11" height="11" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden>
          <circle cx="7" cy="7" r="6.5" />
          <path d="M7 6.25v3.75" />
          <path d="M7 4h.01" strokeWidth="1.6" />
        </svg>
      </button>
      {open && (
        <span
          role="note"
          className={`absolute bottom-full mb-2.5 z-20 block w-[220px] bg-enunas-purple px-3.5 py-3 text-left text-[11px] font-normal normal-case tracking-normal leading-relaxed text-white animate-fade-in ${align === 'center' ? 'left-1/2 -translate-x-1/2' : '-left-3'}`}
        >
          {children}
          <span aria-hidden className={`absolute top-full -mt-1 h-2 w-2 rotate-45 bg-enunas-purple ${align === 'center' ? 'left-1/2 -ml-1' : 'left-[13px]'}`} />
        </span>
      )}
    </span>
  )
}
