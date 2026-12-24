import type { CreateOrderDto } from '@/lib/api/modules/orderApi'
import { toShippingAddressDto, type AddressSelection } from './address'

/**
 * The body for both POST /orders/preview and POST /orders. One builder, so what is previewed is
 * what gets ordered. Every item must have a listing id. An offer and a discount code are mutually
 * exclusive; the offer wins.
 */
export function buildOrderRequest(
  items: { defaultListingId?: string; quantity: number }[],
  address: AddressSelection,
  discountCode: string,
  upsellOfferId: number | null,
): CreateOrderDto {
  const code = discountCode.trim()
  return {
    items: items.map((item) => ({ listingId: Number(item.defaultListingId!), quantity: item.quantity })),
    ...(address.mode === 'saved'
      ? { savedAddressId: address.id }
      : { shippingAddress: toShippingAddressDto(address.address) }),
    ...(upsellOfferId != null ? { upsellOfferId } : code ? { discountCode: code } : {}),
  }
}

/** The order as far as the customer has got: ready to be priced, or the first thing that is missing. */
export type OrderDraft =
  | { kind: 'ready'; request: CreateOrderDto }
  | { kind: 'empty' }
  | { kind: 'sign-in' }
  | { kind: 'address' }
  | { kind: 'listing'; itemName: string }

export function draftOrder({ isAuthenticated, items, address, discountCode, upsellOfferId }: {
  isAuthenticated: boolean
  items: { name: string; defaultListingId?: string; quantity: number }[]
  address: AddressSelection | null
  discountCode: string
  upsellOfferId: number | null
}): OrderDraft {
  if (items.length === 0) return { kind: 'empty' }
  if (!isAuthenticated) return { kind: 'sign-in' }
  if (!address) return { kind: 'address' }
  const unlisted = items.find((item) => !item.defaultListingId)
  if (unlisted) return { kind: 'listing', itemName: unlisted.name }
  return { kind: 'ready', request: buildOrderRequest(items, address, discountCode, upsellOfferId) }
}
