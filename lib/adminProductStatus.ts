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
