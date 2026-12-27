import { SERVICE_FACTS } from '@/app/constants'
import type { Loadable } from './loadable'
import type { BrandShipping } from './pricing'

export type DeliveryTime = Pick<BrandShipping, 'deliveryDays'>

/** The last of "2–7" working days, for a brand without its own time next to one that has set it. */
const GENERAL_MAX_DAYS = Number(SERVICE_FACTS.deliveryDays.split('–')[1])

/** One delivery time for an order from several brands: the slowest, so no parcel comes after it. */
export function orderDelivery(profiles: Loadable<BrandShipping>[]): Loadable<DeliveryTime> {
  const days: (number | null)[] = []
  for (const profile of profiles) {
    if (profile.kind !== 'loaded') return { kind: profile.kind }
    days.push(profile.value.deliveryDays ?? null)
  }
  const deliveryDays = days.every(d => d === null) ? null : Math.max(...days.map(d => d ?? GENERAL_MAX_DAYS))
  return { kind: 'loaded', value: { deliveryDays } }
}
