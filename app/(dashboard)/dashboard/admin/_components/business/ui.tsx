'use client'

import type { ReactNode } from 'react'
import { X, AlertTriangle, Info } from 'lucide-react'
import { cn } from '@/lib/utils'

export const FONT = { fontFamily: 'var(--font-league-spartan)' }

export const inputCls =
  'w-full h-9 px-3 text-[13px] border border-[#E8E8E8] bg-white rounded-lg focus:outline-none focus:border-[#370E4D]/50 focus-visible:ring-2 focus-visible:ring-[#370E4D]/15 transition-colors duration-200 disabled:bg-[#F5F5F0] disabled:text-[#6B6B6B]'

export function Field({
  label, error, hint, children, className,
}: { label: string; error?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block space-y-1', className)} style={FONT}>
      <span className="block text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B]">{label}</span>
      {children}
      {error ? <span className="block text-[12px] text-[#8B1E3F]">{error}</span>
        : hint ? <span className="block text-[12px] text-[#6B6B6B]">{hint}</span> : null}
    </label>
  )
}

type Tone = 'warn' | 'error' | 'info' | 'success'
const TONES: Record<Tone, { color: string; bg: string; border: string }> = {
  warn:    { color: '#7A5C1E', bg: 'rgba(122,92,30,0.06)', border: 'rgba(122,92,30,0.25)' },
  error:   { color: '#8B1E3F', bg: 'rgba(139,30,63,0.05)', border: 'rgba(139,30,63,0.25)' },
  info:    { color: '#2D2D2D', bg: '#FFFFFF', border: '#E8E8E8' },
  success: { color: '#1A5A3C', bg: 'rgba(26,90,60,0.06)', border: 'rgba(26,90,60,0.2)' },
}

export function Notice({ tone = 'warn', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  const t = TONES[tone]
  const Icon = tone === 'info' ? Info : AlertTriangle
  return (
    <div className={cn('flex items-start gap-2 text-[12px] leading-relaxed rounded-xl border px-4 py-2.5', className)}
      style={{ ...FONT, color: t.color, background: t.bg, borderColor: t.border }}>
      <Icon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function Badge({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  const t = TONES[tone]
  return (
    <span className="inline-flex items-center text-[12px] uppercase tracking-[0.06em] font-medium rounded-md px-2 py-0.5 border"
      style={{ ...FONT, color: t.color, background: tone === 'info' ? '#F5F5F0' : t.bg, borderColor: t.border }}>
      {children}
    </span>
  )
}

export function Button({
  children, onClick, variant = 'secondary', disabled, type = 'button', title, className,
}: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  disabled?: boolean; type?: 'button' | 'submit'; title?: string; className?: string
}) {
  const v = {
    primary: 'bg-[#370E4D] text-white hover:bg-[#4A1566] border border-[#370E4D]',
    secondary: 'border border-[#370E4D]/30 text-[#370E4D] bg-white hover:bg-[#370E4D] hover:text-white',
    ghost: 'text-[#6B6B6B] hover:text-[#0A0A0A]',
    danger: 'border border-[#8B1E3F]/30 text-[#8B1E3F] bg-white hover:bg-[#8B1E3F] hover:text-white',
  }[variant]
  return (
    <button type={type} onClick={onClick} disabled={disabled} title={title}
      className={cn('inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-[12px] font-medium transition-colors duration-200 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#370E4D]/40', v, className)}
      style={FONT}>
      {children}
    </button>
  )
}

/** Side panel for forms, history and confirmations. */
export function Drawer({ title, onClose, children, width = 560 }: { title: string; onClose: () => void; children: ReactNode; width?: number }) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Schließen" className="absolute inset-0 bg-black/25 animate-fade-in" onClick={onClose} />
      <div className="relative h-full bg-white overflow-y-auto shadow-[-8px_0_32px_rgba(0,0,0,0.08)] animate-fade-in"
        style={{ width: `min(${width}px, 100vw)` }}>
        <div className="sticky top-0 z-10 bg-white flex items-center justify-between px-6 h-14 border-b border-[#F0F0EB]">
          <h3 className="text-[14px] font-semibold text-[#0A0A0A]" style={FONT}>{title}</h3>
          <button onClick={onClose} aria-label="Schließen"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#6B6B6B] hover:text-[#0A0A0A] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#370E4D]/40">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  )
}

/** A label/value line in figure blocks. */
export function Figure({ label, value, hint, strong, muted, negative }: {
  label: string; value: string; hint?: string; strong?: boolean; muted?: boolean; negative?: boolean
}) {
  return (
    <div style={FONT}>
      <p className={cn('text-[12px] uppercase tracking-[0.06em] mb-1', muted ? 'text-[#6B6B6B]' : 'text-[#6B6B6B]')}>{label}</p>
      <p className={cn('tabular-nums leading-none',
        strong ? 'text-[22px] font-semibold' : 'text-[15px] font-medium',
        muted && 'text-[#6B6B6B] font-normal',
        negative ? 'text-[#8B1E3F]' : !muted && 'text-[#0A0A0A]')}>{value}</p>
      {hint && <p className="text-[12px] text-[#6B6B6B] mt-1 leading-snug">{hint}</p>}
    </div>
  )
}

export function ReasonForm({
  label, placeholder, submitLabel, busy, error, value, onChange, onSubmit, onCancel,
}: {
  label: string; placeholder?: string; submitLabel: string; busy: boolean; error: string | null
  value: string; onChange: (v: string) => void; onSubmit: () => void; onCancel: () => void
}) {
  const len = value.trim().length
  return (
    <div className="space-y-2">
      <Field label={label} error={error ?? undefined}>
        <textarea autoFocus rows={3} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
          className={cn(inputCls, 'h-auto py-2 resize-y')} />
      </Field>
      <div className="flex items-center justify-between gap-2">
        <span className={cn('text-[12px] tabular-nums', len > 500 ? 'text-[#8B1E3F]' : 'text-[#6B6B6B]')} style={FONT}>{len}/500</span>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>Abbrechen</Button>
          <Button variant="primary" onClick={onSubmit} disabled={busy || !len || len > 500}>{busy ? 'Wird gespeichert…' : submitLabel}</Button>
        </div>
      </div>
    </div>
  )
}
