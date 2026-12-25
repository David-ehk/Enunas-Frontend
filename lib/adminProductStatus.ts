import { isProductLive } from './product'

export type ProductStatusTab = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'DEACTIVATED'

/** The filter tab a product status belongs to, so that no product is missing from all of them. */
export function productStatusTab(status: string): ProductStatusTab {
  if (isProductLive(status)) return 'APPROVED'
  switch (status) {
    case 'PENDING':
    case 'REJECTED':
      return status
    // The backend calls a hidden product SUSPENDED.
    case 'SUSPENDED':
    case 'HIDDEN':
      return 'SUSPENDED'
    default:
      return 'DEACTIVATED'
  }
}

/** The tab in the brand's own list. The brand sees a product the admin hid as "Deaktiviert", the admin as "Gesperrt". */
export function vendorProductStatusTab(status: string): Exclude<ProductStatusTab, 'SUSPENDED'> {
  const tab = productStatusTab(status)
  return tab === 'SUSPENDED' ? 'DEACTIVATED' : tab
}
