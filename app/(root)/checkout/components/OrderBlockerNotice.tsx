import RetryLink from '@/components/RetryLink'

/** What still keeps the order from being placed. */
export type OrderBlocker =
  | { kind: 'delivery-loading' }
  | { kind: 'delivery-failed' }
  | { kind: 'price-loading' }
  | { kind: 'price-failed'; reason: string }

interface Props {
  blocker: OrderBlocker
  /** The customer already tried to order: then waiting is worth a word too. */
  tried: boolean
  onRetryDelivery: () => void
  onRetryPrice: () => void
}

const errorClass = 'font-league-spartan text-xs leading-relaxed text-enunas-error'
const waitClass = 'font-league-spartan text-xs text-enunas-gray-dark'

export default function OrderBlockerNotice({ blocker, tried, onRetryDelivery, onRetryPrice }: Props) {
  switch (blocker.kind) {
    case 'delivery-loading':
      return tried && <p role="status" className={waitClass}>Die Lieferzeit wird noch geladen. Bitte einen Moment.</p>
    case 'price-loading':
      return tried && <p role="status" className={waitClass}>Der Gesamtbetrag wird noch berechnet. Bitte einen Moment.</p>
    case 'delivery-failed':
      return (
        <p role="alert" className={errorClass}>
          Wir konnten die Lieferzeit nicht laden. Bestellen kannst du, sobald sie bei jedem Artikel steht.
          Klappt es nicht, schreib uns an{' '}
          <a href="mailto:info@enunas.com" className="underline hover:no-underline">info@enunas.com</a>.{' '}
          <RetryLink label="Lieferzeit erneut laden" onClick={onRetryDelivery} />
        </p>
      )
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
