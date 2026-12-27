import type { ReactNode } from 'react'
import Image from 'next/image'
import OrderTerms from './OrderTerms'

const focusClass =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple'

interface Props {
  applePayAvailable: boolean
  disabled: boolean
  onApplePay: () => void
  onPayPal: () => void
  /** What went wrong or is still missing after one of these buttons was used. */
  feedback: ReactNode
  /** The expected delivery day. */
  delivery: ReactNode
}

/** Only the logos, PayPal first: the owner's decision of 27 Dec 2026, open legal question in ISS-0092. */
export default function ExpressCheckout({ applePayAvailable, disabled, onApplePay, onPayPal, feedback, delivery }: Props) {
  return (
    <section aria-labelledby="express-heading">
      <h2 id="express-heading" className="font-league-spartan text-xs uppercase tracking-[0.15em] text-enunas-gray-medium text-center mb-4">
        Express-Checkout
      </h2>
      <div className={`grid gap-3 ${applePayAvailable ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <button
          type="button"
          onClick={onPayPal}
          disabled={disabled}
          aria-label="Kaufen mit PayPal"
          className={`flex h-14 items-center justify-center rounded-[6px] bg-[#FFC439] cursor-pointer transition-[opacity,transform] duration-300 ease-out-expo hover:opacity-85 active:scale-[0.98] motion-reduce:active:scale-100 disabled:opacity-60 disabled:cursor-not-allowed ${focusClass}`}
        >
          <Image src="/assets/icons/payment/paypal-mark.svg" alt="" width={83} height={22} className="h-auto w-[83px]" />
        </button>
        {applePayAvailable && (
          // Apple draws this button itself; its guidelines rule out a home-made one.
          <button
            type="button"
            lang="de"
            onClick={onApplePay}
            disabled={disabled}
            aria-label="Kaufen mit Apple Pay"
            className={`apple-pay-button h-14 w-full rounded-[6px] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${focusClass}`}
          />
        )}
      </div>
      <div className="mt-3 space-y-3">
        <OrderTerms delivery={delivery} />
        {feedback}
      </div>
      <div className="flex items-center gap-4 mt-8" role="separator">
        <span className="h-px flex-1 bg-enunas-gray-light" />
        <span className="font-league-spartan text-[11px] uppercase tracking-[0.15em] text-enunas-gray-medium">Oder</span>
        <span className="h-px flex-1 bg-enunas-gray-light" />
      </div>
    </section>
  )
}
