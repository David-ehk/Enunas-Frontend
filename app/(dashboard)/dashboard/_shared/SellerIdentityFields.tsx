'use client'

import type { IdentityField, IdentityForm } from '@/lib/brandSettingsValidation'

const labelCls = 'text-[10px] uppercase tracking-[0.12em] text-[#6B6B6B] font-medium mb-1.5'
const inputCls = 'w-full text-[13px] border bg-white rounded-none px-3.5 py-2.5 focus:outline-none focus:border-[#370E4D]/50 transition-colors duration-200'
const font = { fontFamily: 'var(--font-league-spartan)' } as const

interface Props {
  value: IdentityForm
  onChange: (next: IdentityForm) => void
  /** Field errors, keyed by field name. */
  errors?: Partial<Record<IdentityField, string>>
  /** The server reported missing identity fields: the banner turns into the error state. */
  bannerError?: boolean
}

export function SellerIdentityFields({ value, onChange, errors = {}, bannerError = false }: Props) {
  const set = (patch: Partial<IdentityForm>) => onChange({ ...value, ...patch })
  const border = (f: IdentityField) => (errors[f] ? 'border-[#8B1E3F]' : 'border-[#E8E8E8]')
  const err = (f: IdentityField) =>
    errors[f] ? <p className="mt-1 text-[11px] text-[#8B1E3F]" style={font}>{errors[f]}</p> : null

  return (
    <div className="space-y-4">
      <p
        className="text-[11px] leading-[1.6] px-3 py-2 border"
        style={{ ...font, color: bannerError ? '#8B1E3F' : '#6B6B6B', borderColor: bannerError ? '#8B1E3F' : '#E8E8E8', background: bannerError ? 'rgba(139,30,63,0.05)' : '#FAFAF8' }}
        role={bannerError ? 'alert' : undefined}
      >
        Für die steuerliche Meldung benötigt
      </p>

      <fieldset>
        <legend className={labelCls} style={font}>Ich bin</legend>
        <div className="flex gap-6">
          {([['INDIVIDUAL', 'Privatperson'], ['ENTITY', 'Unternehmen']] as const).map(([v, label]) => (
            <label key={v} className="flex items-center gap-2 text-[13px] text-[#2D2D2D] cursor-pointer" style={font}>
              <input
                type="radio"
                name="sellerType"
                checked={value.sellerType === v}
                onChange={() => set({ sellerType: v })}
                className="accent-[#370E4D]"
              />
              {label}
            </label>
          ))}
        </div>
        {err('sellerType')}
      </fieldset>

      {value.sellerType === 'INDIVIDUAL' && (
        <div>
          <label htmlFor="identity-dateOfBirth" className={`block ${labelCls}`} style={font}>Geburtsdatum</label>
          <input id="identity-dateOfBirth" type="date" value={value.dateOfBirth} onChange={e => set({ dateOfBirth: e.target.value })} className={`${inputCls} ${border('dateOfBirth')}`} style={font} />
          {err('dateOfBirth')}
        </div>
      )}

      {value.sellerType === 'ENTITY' && (
        <div>
          <label htmlFor="identity-businessRegistrationNumber" className={`block ${labelCls}`} style={font}>Handelsregisternummer</label>
          <input id="identity-businessRegistrationNumber" type="text" maxLength={64} value={value.businessRegistrationNumber} onChange={e => set({ businessRegistrationNumber: e.target.value })} className={`${inputCls} ${border('businessRegistrationNumber')}`} style={font} placeholder="z. B. HRB 12345" />
          {err('businessRegistrationNumber')}
        </div>
      )}

      <div>
        <label htmlFor="identity-taxIdentificationNumber" className={`block ${labelCls}`} style={font}>Steuerliche Identifikationsnummer</label>
        <input id="identity-taxIdentificationNumber" type="text" maxLength={64} value={value.taxIdentificationNumber} onChange={e => set({ taxIdentificationNumber: e.target.value })} className={`${inputCls} ${border('taxIdentificationNumber')}`} style={font} placeholder="Steuer-IdNr. oder ausländische TIN" />
        {err('taxIdentificationNumber')}
      </div>
    </div>
  )
}
