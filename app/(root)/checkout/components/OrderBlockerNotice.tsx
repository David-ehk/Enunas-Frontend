import RetryLink from '@/components/RetryLink'

/** What still keeps the order from being placed. */
export type OrderBlocker =
  | { kind: 'price-loading' }
  | { kind: 'price-failed'; reason: string }

interface Props {
  blocker: OrderBlocker
  /** The customer already tried to order: then waiting is worth a word too. */
  tried: boolean
  onRetryPrice: () => void
}

const errorClass = 'font-league-spartan text-xs leading-relaxed text-enunas-error'
const waitClass = 'font-league-spartan text-xs text-enunas-gray-dark'

export default function OrderBlockerNotice({ blocker, tried, onRetryPrice }: Props) {
  switch (blocker.kind) {
    case 'price-loading':
      return tried && <p role="status" className={waitClass}>Der Gesamtbetrag wird noch berechnet. Bitte einen Moment.</p>
    case 'price-failed':
      return (
        <p role="alert" className={errorClass}>
          Wir konnten den Gesamtpreis nicht berechnen. {blocker.reason}{' '}
          <RetryLink label="Gesamtpreis erneut berechnen" onClick={onRetryPrice} />
        </p>
      )
    default: {
      const _exhaustive: never = blocker
      return _exhaustive
    }
  }
}
