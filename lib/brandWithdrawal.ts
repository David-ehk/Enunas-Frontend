// What a customer's withdrawal (Widerruf) means for one brand's parcel. The brand answers for its
// own items: "Nicht versendet" (notShippedConfirmed, never shippable again) or "Schon versendet".
import type { ApiOrder, ApiOrderItem, ReturnStatus } from '@/types/api'
import { brandCanShip, isReturnStatus, ownShipment } from './brandRevenue'
import { isItemActive } from './orderItemCancellation'
import { withdrawalCopy } from './withdrawalCopy'

const { badge } = withdrawalCopy.brand

/** Has this brand's parcel left? Orders without a per-brand row fall back to the order status. */
export function brandShipped(order: ApiOrder, brandId: string | number | null): boolean {
  const mine = ownShipment(order, brandId)
  if (mine) return mine.status === 'SHIPPED'
  return order.status === 'SHIPPED' || order.status === 'DELIVERED' || isReturnStatus(order.status)
}

/** Withdrawn items the brand still has to answer for. */
export function openWithdrawnItems(order: ApiOrder, brandId: string | number | null): ApiOrderItem[] {
  if (order.status === 'CANCELLED' || order.status === 'REFUNDED' || brandShipped(order, brandId)) return []
  return (order.items ?? []).filter(i => i.withdrawn && goesIntoParcel(i))
}

export function goesIntoParcel(item: ApiOrderItem): boolean {
  return isItemActive(item) && !item.notShippedConfirmed
}

/** "Versenden": nothing left to answer and at least one item to put into the parcel. */
export function canShipNormally(order: ApiOrder, brandId: string | number | null): boolean {
  const items = order.items ?? []
  return brandCanShip(order, brandId)
    && openWithdrawnItems(order, brandId).length === 0
    && (items.length === 0 || items.some(goesIntoParcel))
}

/** "Versandbereit": the brand still has something to ship or to answer. */
export function isReadyToShip(order: ApiOrder, brandId: string | number | null): boolean {
  return openWithdrawnItems(order, brandId).length > 0 || canShipNormally(order, brandId)
}

/** Collapsed order row: items were not sent and the brand has nothing left to ship. */
export function notShippedBadge(order: ApiOrder, brandId: string | number | null): string | null {
  const items = order.items ?? []
  const confirmed = items.filter(i => i.notShippedConfirmed)
  if (confirmed.length === 0 || (!brandShipped(order, brandId) && items.some(goesIntoParcel))) return null
  return confirmed.every(i => i.cancellationState === 'CANCELLED') ? badge.refunded : badge.refundRunning
}

/** Status of the item's newest return. The backend sends returns oldest first, with numeric ids. */
export function itemReturnStatus(order: ApiOrder, itemId: string): ReturnStatus | undefined {
  return (order.returns ?? []).filter(r => r.orderItemIds.some(id => String(id) === String(itemId))).at(-1)?.status
}

export function withdrawnItemLabel(item: ApiOrderItem, shipped: boolean, returnStatus?: ReturnStatus): string | null {
  if (!item.withdrawn) return null
  if (item.cancellationState === 'CANCELLED') return badge.refunded
  if (item.notShippedConfirmed || item.cancellationState === 'PENDING') return badge.refundRunning
  if (!shipped) return badge.open
  if (returnStatus === 'REFUNDED') return badge.returnRefunded
  if (returnStatus === 'RECEIVED') return badge.returnReceived
  return badge.returnExpected
}
