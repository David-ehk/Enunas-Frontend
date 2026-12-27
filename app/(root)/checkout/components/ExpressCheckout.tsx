import type { ReactNode } from 'react'
import Image from 'next/image'
import { OrderTerms } from './OrderNotice'

const focusClass =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple'

interface Props {
  applePayAvailable: boolean
  disabled: boolean
  onApplePay: () => void
  onPayPal: () => void
  /** What went wrong or is still missing after one of these buttons was used. */
  feedback: ReactNode
}

/** Both buttons place the order, so both say "Kaufen mit" (§ 312j Abs. 3 BGB): a logo alone is not enough. */
export default function ExpressCheckout({ applePayAvailable, disabled, onApplePay, onPayPal, feedback }: Props) {
  return (
    <section aria-labelledby="express-heading">
      <h2 id="express-heading" className="font-league-spartan text-xs uppercase tracking-[0.15em] text-enunas-gray-medium text-center mb-4">
        Express-Checkout
      </h2>
      <div className={`grid gap-3 ${applePayAvailable ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {applePayAvailable && (
          // Apple draws this button itself, with the words "Kaufen mit"; its guidelines rule out a home-made one.
          <button
            type="button"
            lang="de"
            onClick={onApplePay}
            disabled={disabled}
            aria-label="Kaufen mit Apple Pay"
            className={`apple-pay-button h-14 w-full rounded-[6px] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${focusClass}`}
          />
        )}
        <button
          type="button"
          onClick={onPayPal}
          disabled={disabled}
          aria-label="Kaufen mit PayPal"
          className={`flex h-14 items-center justify-center gap-2 rounded-[6px] bg-[#FFC439] cursor-pointer transition-[opacity,transform] duration-300 ease-out-expo hover:opacity-85 active:scale-[0.98] motion-reduce:active:scale-100 disabled:opacity-60 disabled:cursor-not-allowed ${focusClass}`}
        >
          <span className="whitespace-nowrap font-league-spartan text-[15px] text-enunas-black">Kaufen mit</span>
          <Image src="/assets/icons/payment/paypal-mark.svg" alt="" width={83} height={22} className="h-auto w-[62px] sm:w-[83px]" />
        </button>
      </div>
      <div className="mt-3 space-y-3">
        <OrderTerms />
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
