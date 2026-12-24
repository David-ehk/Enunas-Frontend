import type { BrandStatus } from '@/types/api'

/** New brands arrive as PENDING_REVIEW; PENDING and VERIFIED also wait for the admin's approval. */
export function awaitsApproval(status: string): boolean {
  return status === 'PENDING_REVIEW' || status === 'PENDING' || status === 'VERIFIED'
}

/** The backend calls an approved brand ACTIVE; the page itself sets APPROVED right after "Genehmigen". */
export function isBrandApproved(status: string): boolean {
  return status === 'APPROVED' || status === 'ACTIVE'
}

/** Why the products of a brand are not in the shop, null when the brand does not keep them out. */
export const BRAND_BLOCKED_LABEL: Record<BrandStatus, string | null> = {
  ACTIVE: null,
  APPROVED: null,
  SUSPENDED: 'Marke gesperrt',
  REJECTED: 'Marke abgelehnt',
  PENDING_REVIEW: 'Marke noch nicht freigegeben',
  PENDING: 'Marke noch nicht freigegeben',
  VERIFIED: 'Marke noch nicht freigegeben',
}
