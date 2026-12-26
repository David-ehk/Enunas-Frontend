// Pure cart reducers + totals, extracted from app/context/CartContext.tsx so the dedup and
// money math can be unit tested without rendering React. The provider wires its setState
// calls to these. Behaviour must stay identical to the original inline logic.
import type { CartItem } from '@/app/context/CartContext'

/** Sum of quantities across all line items. */
export function cartItemCount(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + i.quantity, 0)
}

/** Sum of price × quantity across all line items. */
export function cartTotal(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + i.price * i.quantity, 0)
}

/** Readable start of a new line's id. It does not decide which line an item belongs to: see findLine. */
export function cartDedupKey(item: Pick<CartItem, 'productId' | 'size' | 'color'>): string {
  return `${item.productId}-${item.size}-${item.color?.id || 'default'}`
}

type LineIdentity = Pick<CartItem, 'productId' | 'size' | 'color' | 'defaultListingId'>

/**
 * The line that holds this item: the one with its listing, else the one with the same product, size
 * and colour name. Never the colour id: that can be a mere position, which moves to another colour.
 */
export function findLine(items: CartItem[], item: LineIdentity): CartItem | undefined {
  return (
    items.find(i => i.defaultListingId !== undefined && i.defaultListingId === item.defaultListingId) ??
    items.find(i => i.productId === item.productId && i.size === item.size && i.color?.name === item.color?.name)
  )
}

/**
 * For carts saved before lines were matched by listing: one listing in two lines passes the stock
 * check line by line, is paid, and is then refunded as a whole.
 */
export function mergeSameListing(items: CartItem[]): CartItem[] {
  return items.reduce<CartItem[]>((lines, item) => {
    const first = lines.find(l => l.defaultListingId !== undefined && l.defaultListingId === item.defaultListingId)
    if (!first) return [...lines, item]
    return lines.map(l => (l === first ? { ...l, quantity: l.quantity + item.quantity } : l))
  }, [])
}

/**
 * Add an item: if its line exists (see findLine), bump the quantity and take over the listing and
 * price just chosen; otherwise append a new line. `idSuffix` is injectable so tests can be deterministic — the
 * provider uses the default (timestamp), matching the original behaviour.
 */
export function addItem(
  items: CartItem[],
  item: Omit<CartItem, 'id' | 'quantity'>,
  idSuffix: () => string = () => String(Date.now()),
): CartItem[] {
  // The cart persists in localStorage and every entry point funnels through here, so the
  // sold-out gate belongs at this level rather than in each caller. Unknown stock (undefined)
  // is not a limit — only a real number constrains the line.
  if (item.stockQuantity === 0) return items

  const existing = findLine(items, item)
  if (existing) {
    const limit = item.stockQuantity ?? existing.stockQuantity
    if (limit !== undefined && existing.quantity >= limit) return items
    // Without a listing the item knows neither its listing nor that listing's price.
    const chosen = item.defaultListingId === undefined ? {} : { ...item, stockQuantity: limit }
    return items.map(i => (i.id === existing.id ? { ...i, ...chosen, quantity: i.quantity + 1 } : i))
  }
  const newItem: CartItem = {
    ...item,
    id: `${cartDedupKey(item)}-${idSuffix()}`,
    quantity: 1,
  }
  return [...items, newItem]
}

/** Set a line's quantity; quantity ≤ 0 removes the line, and stock caps the upper end. */
export function updateQty(items: CartItem[], itemId: string, quantity: number): CartItem[] {
  if (quantity <= 0) return items.filter(i => i.id !== itemId)
  return items.map(i => {
    if (i.id !== itemId) return i
    const capped = i.stockQuantity !== undefined ? Math.min(quantity, i.stockQuantity) : quantity
    return { ...i, quantity: capped }
  })
}

/** Remove a line by id. */
export function removeItem(items: CartItem[], itemId: string): CartItem[] {
  return items.filter(i => i.id !== itemId)
}
