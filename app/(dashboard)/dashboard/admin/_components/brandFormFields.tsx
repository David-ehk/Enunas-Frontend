import React from 'react'

export function FLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium mb-1.5"
      style={{ fontFamily: 'var(--font-league-spartan)' }}>
      {children}
    </p>
  )
}
export function FInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <input type="text" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
      className="w-full text-[13px] border border-[#E8E8E8] bg-white rounded-lg px-3 py-2 focus:outline-none focus:border-[#370E4D]/40 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200 placeholder:text-[#767676]"
      style={{ fontFamily: 'var(--font-league-spartan)' }} />
  )
}

/* ── Financial stat card (used inside the slide-over panel) ── */
