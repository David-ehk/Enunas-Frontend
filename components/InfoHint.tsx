'use client'

import { useState, type ReactNode } from 'react'

/** A small circled "i" that opens a short explanation above it. Click rather than hover, so it works on touch. */
export default function InfoHint({ label, children, align = 'center' }: { label: string; children: ReactNode; align?: 'start' | 'center' }) {
  const [open, setOpen] = useState(false)
  return (
    <span
      className="relative inline-block align-middle ml-1.5"
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
      onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className="flex h-[15px] w-[15px] items-center justify-center rounded-full border border-current text-[10px] leading-none normal-case cursor-pointer hover:text-enunas-purple focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple"
      >
        i
      </button>
      {open && (
        <span
          role="note"
          className={`absolute bottom-full mb-2 z-20 block w-[220px] border border-enunas-gray-light bg-white p-3 text-left text-[11px] font-normal normal-case tracking-normal leading-relaxed text-enunas-gray-dark ${align === 'center' ? 'left-1/2 -translate-x-1/2' : '-left-2'}`}
        >
          {children}
        </span>
      )}
    </span>
  )
}
