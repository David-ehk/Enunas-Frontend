import { fetcher } from '../fetcher';
import type { ReturnStatus } from '@/types/api'

export type WithdrawalItemStatus = 'NOT_SHIPPED' | 'SHIPPED' | 'DELIVERED'
export type NotWithdrawableReason = 'CANCELLED' | 'ALREADY_WITHDRAWN' | 'ALREADY_RETURNED' | 'DEADLINE_PASSED'

export interface WithdrawalLookupItem {
  itemId: number
  productName: string
  brandId: number
  brandName: string
  size: string | null
  color: string | null
  quantity: number
  status: WithdrawalItemStatus
  deadline: string | null
  withdrawable: boolean
  reasonNotWithdrawable: NotWithdrawableReason | null
  notShippedConfirmed: boolean
  returnStatus: ReturnStatus | null
  /** A refund was started and nobody knows whether it went out. Not sent by the backend yet. */
  refundUnclear?: boolean
}

export interface WithdrawalLookup {
  orderNumber: string
  /** The buyer's name, for the customer to confirm (§ 356a (2) no. 1 BGB). Not sent by the backend yet. */
  customerName?: string | null
  items: WithdrawalLookupItem[]
}

export interface WithdrawalReceipt {
  declarationId: number
  receivedAt: string
  orderNumber: string
  returnNumbers: string[]
  /** The items whose return was opened. Not sent by the backend yet. */
  returnItemIds?: number[]
}

export interface AdminWithdrawal {
  declarationId: number
  orderNumber: string
  email: string
  receivedAt: string
  items: WithdrawalLookupItem[]
  refundOpen: boolean
  note: string | null
}

export interface WithdrawalSubmit { orderNumber: string; email: string; itemIds: number[]; note?: string }

export const withdrawalApi = {
  // Public routes: no token, the customer proves themselves with order number + email.
  lookup(orderNumber: string, email: string): Promise<WithdrawalLookup> {
    return fetcher<WithdrawalLookup>('/public/withdrawals/lookup', {
      method: 'POST',
      body: JSON.stringify({ orderNumber: orderNumber.trim(), email: email.trim() }),
      auth: false,
    });
  },

  submit(dto: WithdrawalSubmit): Promise<WithdrawalReceipt> {
    return fetcher<WithdrawalReceipt>('/public/withdrawals', {
      method: 'POST',
      body: JSON.stringify({ ...dto, orderNumber: dto.orderNumber.trim(), email: dto.email.trim() }),
      auth: false,
    });
  },

  adminList(page = 0): Promise<{ content: AdminWithdrawal[]; totalPages: number }> {
    return fetcher<{ content: AdminWithdrawal[]; totalPages: number }>(`/admin/withdrawals?page=${page}&size=50`);
  },

  adminRefund(declarationId: number, itemIds: number[], withoutBrandAnswer: boolean): Promise<AdminWithdrawal> {
    return fetcher<AdminWithdrawal>(`/admin/withdrawals/${declarationId}/refund`, {
      method: 'POST',
      body: JSON.stringify({ itemIds, withoutBrandAnswer }),
    });
  },
};
