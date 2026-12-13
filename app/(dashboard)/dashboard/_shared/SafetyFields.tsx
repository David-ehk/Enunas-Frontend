'use client'

import { useState } from 'react'
import { SAFETY_CONTACT_FIELDS, SAFETY_FIELD_LABELS, type SafetyForm } from '@/lib/productSafetyForm'

const labelCls = 'text-[10px] uppercase tracking-[0.12em] text-[#6B6B6B] font-medium mb-1.5'
const inputCls = 'w-full text-[13px] border border-[#E8E8E8] bg-white rounded-none px-3.5 py-2.5 focus:outline-none focus:border-[#370E4D]/50 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200'
const font = { fontFamily: 'var(--font-league-spartan)' } as const

type Hints = Partial<Record<keyof SafetyForm, string | number | null | undefined>>

const EXAMPLES: Partial<Record<keyof SafetyForm, string>> = {
  manufacturerName: 'z. B. Musterlabel, Inh. Anna Muster',
  manufacturerAddress: 'z. B. Musterstraße 12, 80331 München, Deutschland',
  manufacturerEmail: 'z. B. kontakt@musterlabel.de',
  euResponsibleName: 'z. B. Muster Import GmbH',
  euResponsibleAddress: 'z. B. Beispielweg 3, 10115 Berlin, Deutschland',
  euResponsibleEmail: 'z. B. sicherheit@muster-import.de',
}

interface FieldsProps {
  value: SafetyForm
  onChange: (next: SafetyForm) => void
  errors?: Record<string, string>
  /** Show the EU responsible person group (brand established outside the EU). */
  showEu: boolean
  /** Product overrides: adds safetyInformation, producerGuaranteeYears and the "leer = Standard der Marke" hints. */
  product?: boolean
  /** Resolved values (product overrides) shown as placeholder / hint text. */
  hints?: Hints
}

function Field({
  name, value, onChange, errors, hints, product, multiline,
}: {
  name: keyof SafetyForm
  value: SafetyForm
  onChange: (next: SafetyForm) => void
  errors?: Record<string, string>
  hints?: Hints
  product?: boolean
  multiline?: boolean
}) {
  const isContact = (SAFETY_CONTACT_FIELDS as readonly string[]).includes(name)
  const hint = hints?.[name]
  const hintText = hint !== null && hint !== undefined && hint !== '' ? String(hint) : ''
  const common = {
    id: `safety-${name}`,
    value: value[name] ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [name]: e.target.value }),
    placeholder: (product && hintText) || EXAMPLES[name] || '',
    className: inputCls,
    style: font,
    'aria-invalid': errors?.[name] ? true : undefined,
  }
  return (
    <div>
      <label htmlFor={common.id} className={`block ${labelCls}`} style={font}>{SAFETY_FIELD_LABELS[name]}</label>
      {multiline
        ? <textarea {...common} rows={3} style={{ ...font, resize: 'vertical' }} />
        : <input type={name.endsWith('Email') ? 'email' : 'text'} {...common} />}
      {product && isContact && (
        <p className="mt-1 text-[11px] text-[#6B6B6B]" style={font}>
          leer = Standard der Marke{hintText ? ` (aktuell: ${hintText})` : ''}
        </p>
      )}
      {errors?.[name] && <p className="mt-1 text-[11px] text-[#8B1E3F]" style={font}>{errors[name]}</p>}
    </div>
  )
}

export function SafetyFields({ value, onChange, errors, showEu, product, hints }: FieldsProps) {
  const shared = { value, onChange, errors, hints, product }
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <p className="text-[12px] font-semibold text-[#0A0A0A]" style={font}>Hersteller</p>
        <Field name="manufacturerName" {...shared} />
        <Field name="manufacturerAddress" {...shared} multiline />
        <Field name="manufacturerEmail" {...shared} />
      </div>
      {showEu && (
        <div className="space-y-3">
          <p className="text-[12px] font-semibold text-[#0A0A0A]" style={font}>EU-Verantwortlicher</p>
          <Field name="euResponsibleName" {...shared} />
          <Field name="euResponsibleAddress" {...shared} multiline />
          <Field name="euResponsibleEmail" {...shared} />
        </div>
      )}
      {product && (
        <div className="space-y-3">
          <Field name="safetyInformation" {...shared} multiline />
          <div>
            <Field name="producerGuaranteeYears" {...shared} />
            <p className="mt-1 text-[11px] text-[#6B6B6B]" style={font}>
              Einmal gesetzt, kann die Garantiedauer nicht entfernt werden.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

/** Collapsed-by-default wrapper for product overrides. */
export function SafetySection(props: FieldsProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border border-[#E8E8E8]">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between px-4 py-3 text-left text-[12px] font-medium text-[#370E4D] hover:bg-[#F5F5F0] transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#370E4D]"
        style={font}
      >
        <span>Produktsicherheit (optional)</span>
        <span aria-hidden>{open ? '−' : '+'}</span>
      </button>
      {open && <div className="px-4 pb-4 pt-2"><SafetyFields {...props} product /></div>}
    </div>
  )
}
