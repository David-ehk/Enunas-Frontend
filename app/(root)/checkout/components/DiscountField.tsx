import { useId, type FormEvent, type RefObject } from 'react'

export interface CouponMessage {
  type: 'success' | 'info'
  text: string
}

interface Props {
  /** While true the code field gives way to the offer: the two can never be sent together. */
  offerApplied: boolean
  /** The latest preview already includes the offer discount. */
  offerDiscounted: boolean
  offerError: string | null
  onRemoveOffer: () => void
  inputRef: RefObject<HTMLInputElement | null>
  value: string
  onChange: (value: string) => void
  onApply: (e: FormEvent) => void
  message: CouponMessage | null
}

export default function DiscountField({
  offerApplied, offerDiscounted, offerError, onRemoveOffer,
  inputRef, value, onChange, onApply, message,
}: Props) {
  const inputId = useId()
  return (
    <>
      {offerError && (
        <p role="alert" className="font-league-spartan text-[11px] text-enunas-error mt-3">
          {offerError}
        </p>
      )}

      {offerApplied ? (
        <div className="pt-4 mt-4 border-t border-enunas-gray-light space-y-2">
          <p className="font-league-spartan text-[11px] text-enunas-black leading-relaxed">
            Exklusiv-Angebot aktiv — nicht mit einem Rabattcode kombinierbar.
            {offerDiscounted ? '' : ' Der Rabatt wird berechnet, sobald eine Lieferadresse ausgewählt ist.'}
          </p>
          <button
            type="button"
            onClick={onRemoveOffer}
            className="font-league-spartan text-[11px] uppercase tracking-[0.15em] text-enunas-purple underline hover:no-underline transition-colors duration-200"
          >
            Angebot entfernen, um einen Code einzugeben
          </button>
        </div>
      ) : (
        <>
          {/* Coupon code — applying it re-runs the checkout preview, which is what actually
              confirms or rejects the code against the backend. */}
          <form onSubmit={onApply} className="pt-5 mt-5 border-t border-enunas-gray-light">
            <label htmlFor={inputId} className="block mb-2.5 font-cormorant text-[16px] tracking-[0.04em] text-enunas-black">
              Rabattcode oder Gutschein
            </label>
            <div className="flex h-12 bg-white border border-enunas-purple/25 transition-colors duration-300 ease-out-expo focus-within:border-enunas-purple">
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                name="coupon"
                placeholder="Gutscheincode"
                value={value}
                onChange={e => onChange(e.target.value)}
                // 16px on phones: Safari zooms into a smaller field.
                className="flex-1 min-w-0 px-4 font-league-spartan text-[16px] md:text-[13px] tracking-[0.04em] text-enunas-black bg-transparent placeholder:text-enunas-gray-medium focus:outline-none"
              />
              <button
                type="submit"
                className="flex-shrink-0 px-5 font-cormorant text-[17px] tracking-[0.04em] text-enunas-purple border-l border-enunas-purple/25 cursor-pointer hover:bg-enunas-purple hover:text-white transition-colors duration-300 ease-out-expo focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple"
              >
                Anwenden
              </button>
            </div>
          </form>
          {message && (
            <p
              className={`font-league-spartan text-[11px] mt-2 ${
                message.type === 'success' ? 'text-enunas-success' : 'text-enunas-gray-medium'
              }`}
            >
              {message.text}
            </p>
          )}
        </>
      )}
    </>
  )
}
