import { SERVICE_FACTS } from '@/app/constants'
import RetryLink from '@/components/RetryLink'
import { deliveryDate, formatDeliveryDate } from '@/lib/deliveryDate'
import type { Loadable } from '@/lib/loadable'
import type { DeliveryTime } from '@/lib/orderDelivery'

interface Props {
  profile: Loadable<DeliveryTime>
  onRetry: () => void
}

/** Expected arrival. The general time counts only once we know that the brand has set none. */
export default function DeliveryEstimate({ profile, onRetry }: Props) {
  switch (profile.kind) {
    case 'loading':
      return <span>Lieferzeit wird geladen …</span>
    case 'failed':
      return <span>Die Lieferzeit ist gerade nicht verfügbar. <RetryLink label="Lieferzeit erneut laden" onClick={onRetry} /></span>
    case 'loaded': {
      const days = profile.value.deliveryDays
      return days
        ? <span>Voraussichtlich bei dir: <span className="font-semibold">{formatDeliveryDate(deliveryDate(new Date(), days))}</span></span>
        : <span>{`Lieferzeit: ${SERVICE_FACTS.deliveryDays} Werktage`}</span>
    }
    default: {
      const _exhaustive: never = profile
      return _exhaustive
    }
  }
}
