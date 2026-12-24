import Image from 'next/image'
import { PAYMENT_METHODS, type PaymentChoiceId } from '@/lib/paymentMethods'

interface PaymentOption {
  id: PaymentChoiceId
  label: string
  hint: string
}

const OPTIONS: PaymentOption[] = [
  {
    id: 'mollie',
    label: 'Karte, Banküberweisung und weitere',
    hint: 'Du wählst nach der Bestellung auf der Seite unseres Zahlungsdienstleisters Mollie.',
  },
  { id: 'paypal', label: 'PayPal', hint: 'Nach der Bestellung geht es direkt zu PayPal.' },
  { id: 'apple-pay', label: 'Apple Pay', hint: 'Du bestätigst die Zahlung auf deinem Gerät.' },
]

interface Props {
  value: PaymentChoiceId
  onChange: (value: PaymentChoiceId) => void
  applePayAvailable: boolean
  disabled: boolean
}

/**
 * Only chooses the method. The order is placed by the button under it: § 312j BGB lets no button
 * order that does not say so, and a PayPal logo does not.
 */
export default function PaymentChoice({ value, onChange, applePayAvailable, disabled }: Props) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-4 p-0 font-league-spartan text-xs uppercase tracking-[0.15em] text-enunas-gray-medium">
        Zahlungsart
      </legend>
      <div className="flex flex-col gap-3">
        {OPTIONS.filter(o => o.id !== 'apple-pay' || applePayAvailable).map(({ id, label, hint }) => (
          <label
            key={id}
            className={`flex items-center gap-4 border px-4 py-3.5 transition-colors duration-200 focus-within:ring-1 focus-within:ring-enunas-purple ${
              disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
            } ${value === id ? 'border-enunas-purple bg-enunas-purple-muted' : 'border-enunas-gray-light bg-white hover:border-enunas-gray-medium'}`}
          >
            <input
              type="radio"
              name="payment"
              value={id}
              checked={value === id}
              disabled={disabled}
              onChange={() => onChange(id)}
              className="h-4 w-4 flex-shrink-0 accent-enunas-purple"
            />
            <span className="min-w-0 flex-1">
              <span className="block font-league-spartan text-sm text-enunas-black">{label}</span>
              <span className="mt-0.5 block font-league-spartan text-[11px] leading-relaxed text-enunas-gray-medium">{hint}</span>
            </span>
            <span className="flex flex-shrink-0 gap-1" aria-hidden>
              {PAYMENT_METHODS.filter(m => m.choice === id).map(({ file }) => (
                <Image
                  key={file}
                  src={`/assets/icons/payment/${file}.svg`}
                  alt=""
                  width={36}
                  height={24}
                  className="h-auto w-8 border border-enunas-gray-light sm:w-9"
                />
              ))}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
