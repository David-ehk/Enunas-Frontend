import { fetcher, getBaseUrl } from '../fetcher';
import type { ApiPage, AdminBrand, ManufacturerContact, SellerIdentity, AdminCustomer, AdminPayout, ApiOrder, PayoutDashboard, AdminApiProduct, CancelReason, SafetyIncompleteRow } from '@/types/api';

interface Page<T> { content: T[] }
function unpage<T>(res: Page<T> | T[]): T[] {
  return Array.isArray(res) ? res : (res.content ?? []);
}

/** Orders per request, the most the backend sends at once. Newest first. */
export const ADMIN_ORDERS_PAGE = 100;

/** Customers per request. Oldest first. */
export const ADMIN_CUSTOMERS_PAGE = 100;

export const adminApi = {
  brands: {
    async getAll(): Promise<AdminBrand[]> {
      return unpage(await fetcher<Page<AdminBrand> | AdminBrand[]>('/admin/brands?page=0&size=100'));
    },
    async approve(id: string): Promise<void> {
      return fetcher<void>(`/admin/brands/${id}/approve`, { method: 'POST' });
    },
    async reject(id: string): Promise<void> {
      return fetcher<void>(`/admin/brands/${id}/reject`, { method: 'POST' });
    },
    async suspend(id: string): Promise<void> {
      return fetcher<void>(`/admin/brands/${id}/suspend`, { method: 'POST' });
    },
    async verifyVatId(id: string): Promise<AdminBrand> {
      return fetcher<AdminBrand>(`/admin/brands/${id}/verify-vat-id`, { method: 'POST' });
    },
    // Backend SetPayoutProfileDto = { iban, bankAccountHolder } — nothing else
    async setPayoutProfile(id: string, dto: { iban: string; bankAccountHolder: string }): Promise<AdminBrand> {
      return fetcher<AdminBrand>(`/admin/brands/${id}/payout-profile`, {
        method: 'PATCH',
        body: JSON.stringify(dto),
      });
    },

    // Backend SetShippingProfileDto = { shippingCost, freeShippingThreshold, originCountry }.
    // ⚠️ Full-replace PATCH despite the verb — all three are written on every call, so callers
    // must always submit all three (pre-filled with current values), never a partial object; an
    // omitted field is cleared. freeShippingThreshold: null = none, never 0.
    // shippingCost: null unsets it (falls back to the platform default rate); 0 is an explicit
    // free-shipping override; a positive number is the brand's flat rate. originCountry is a
    // 2-letter ISO-3166 code. The response includes the stored shippingProfile, whose delivery
    // days are set by the brand, not here.
    async setShippingProfile(id: string, dto: {
      shippingCost: number | null; freeShippingThreshold: number | null; originCountry: string;
    }): Promise<AdminBrand> {
      return fetcher<AdminBrand>(`/admin/brands/${id}/shipping-profile`, {
        method: 'PATCH',
        body: JSON.stringify(dto),
      });
    },

    // Backend AdminBrandMasterDataDto: address fields are @NotBlank (mandatory),
    // country is 2-letter; `domestic` is derived server-side from addressCountry === 'DE'.
    async updateStammdaten(id: string, dto: {
      legalName: string; addressStreet: string; addressPostalCode: string;
      addressCity: string; addressCountry: string; vatId?: string; taxNumber?: string;
    } & ManufacturerContact & SellerIdentity): Promise<AdminBrand> {
      return fetcher<AdminBrand>(`/admin/brands/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(dto),
      });
    },

    // 204, no body. 409 when the brand has no incomplete products.
    async safetyReminder(brandId: string | number): Promise<void> {
      return fetcher<void>(`/admin/brands/${brandId}/safety-reminder`, { method: 'POST' });
    },

    async export22f(id: string, period: string, format: 'csv' | 'json'): Promise<Blob> {
      const token = typeof window !== 'undefined' ? localStorage.getItem('enunas_token') : null;
      const BASE = getBaseUrl();
      const res = await fetch(`${BASE}/admin/brands/${id}/22f-export?period=${period}&format=${format}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      if (!res.ok) throw new Error(`Export fehlgeschlagen (${res.status})`);
      return res.blob();
    },
  },

  customers: {
    async getAll(): Promise<AdminCustomer[]> {
      return unpage(await fetcher<Page<AdminCustomer> | AdminCustomer[]>(`/admin/customers?page=0&size=${ADMIN_CUSTOMERS_PAGE}`));
    },
    async getById(id: string): Promise<AdminCustomer> {
      return fetcher<AdminCustomer>(`/admin/customers/${id}`);
    },
    // Backend UpdateCustomerProfileDto has no `status` field — there is currently
    // no endpoint to suspend/deactivate a customer account.
  },

  products: {
    async getAll(): Promise<AdminApiProduct[]> {
      return unpage(await fetcher<Page<AdminApiProduct> | AdminApiProduct[]>('/admin/products?page=0&size=100'));
    },
    async approve(id: string): Promise<void> {
      return fetcher<void>(`/admin/products/${id}/approve`, { method: 'POST' });
    },
    async reject(id: string, reason?: string): Promise<void> {
      return fetcher<void>(`/admin/products/${id}/reject`, {
        method: 'POST',
        body: reason ? JSON.stringify({ reason }) : undefined,
      });
    },
    // Plain array (no page): active products with incomplete GPSR data.
    async safetyIncomplete(): Promise<SafetyIncompleteRow[]> {
      return fetcher<SafetyIncompleteRow[]>('/admin/products/safety-incomplete');
    },
    async hide(id: string): Promise<void> {
      return fetcher<void>(`/admin/products/${id}/hide`, { method: 'POST' });
    },
    async delete(id: string): Promise<void> {
      return fetcher<void>(`/admin/products/${id}`, { method: 'DELETE' });
    },
    async deleteVideo(productId: string, videoId: string): Promise<void> {
      return fetcher<void>(`/admin/products/${productId}/videos/${videoId}`, { method: 'DELETE' });
    },
    // Backend UpdateProductDto has no `status` or `price` — status changes go through
    // approve/reject/hide; prices live on listings. Variant updates are BRAND_PARTNER-only.
    async update(id: string, dto: object): Promise<AdminApiProduct> {
      return fetcher<AdminApiProduct>(`/admin/products/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(dto),
      });
    },
  },

  orders: {
    async getAll(): Promise<ApiOrder[]> {
      return unpage(await fetcher<Page<ApiOrder> | ApiOrder[]>(`/admin/orders?page=0&size=${ADMIN_ORDERS_PAGE}&sort=createdAt,desc`));
    },
    async getByStatus(status: string): Promise<ApiOrder[]> {
      return unpage(await fetcher<Page<ApiOrder> | ApiOrder[]>(`/admin/orders/status/${status}?page=0&size=100`));
    },
    async countByStatus(status: string): Promise<number> {
      return (await fetcher<ApiPage<ApiOrder>>(`/admin/orders/status/${status}?page=0&size=1`)).totalElements;
    },
    async updateStatus(orderId: string, status: string): Promise<ApiOrder> {
      return fetcher<ApiOrder>(`/admin/orders/${orderId}/status?status=${status}`, { method: 'PATCH' });
    },
    // Backend CancelOrderDto: reason is the CancelReason enum (@NotNull), free text goes into note
    async cancel(
      orderId: string,
      reason: CancelReason,
      note?: string,
    ): Promise<ApiOrder> {
      return fetcher<ApiOrder>(`/admin/orders/${orderId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason, ...(note ? { note } : {}) }),
      });
    },
    // Order-scoped return actions have been removed. They are deprecated backend
    // compatibility shims and cannot express "approve Brand A but not Brand B" on
    // a multi-brand order. Use adminReturnsApi (scoped by returnNumber) instead.

    async getById(orderId: string): Promise<ApiOrder> {
      return fetcher<ApiOrder>(`/admin/orders/${orderId}`);
    },
    // Backend CancelItemsDto: { orderItemIds, reason, note? }. Items must belong to one brand
    // and one order — the backend enforces this and answers 400 if they don't.
    async cancelItems(
      orderId: string,
      orderItemIds: (string | number)[],
      reason: CancelReason,
      note?: string,
    ): Promise<ApiOrder> {
      return fetcher<ApiOrder>(`/admin/orders/${orderId}/cancel-items`, {
        method: 'POST',
        body: JSON.stringify({ orderItemIds, reason, ...(note ? { note } : {}) }),
      });
    },
    // Only for a claim 5+ minutes old whose refund outcome is unknown (Mollie timeout/5xx).
    // RECORD requires refundId (verified in Mollie by the admin first); RELEASE does not.
    async reconcileCancelItems(
      orderId: string,
      claimKey: string,
      action: 'RECORD' | 'RELEASE',
      refundId?: string,
    ): Promise<ApiOrder> {
      return fetcher<ApiOrder>(`/admin/orders/${orderId}/cancel-items/reconcile`, {
        method: 'POST',
        body: JSON.stringify({ claimKey, action, ...(refundId ? { refundId } : {}) }),
      });
    },
  },

  payouts: {
    async getDashboard(): Promise<PayoutDashboard> {
      return fetcher<PayoutDashboard>('/admin/payouts/dashboard');
    },
    async getAll(status?: string): Promise<AdminPayout[]> {
      const q = status ? `&status=${status}` : '';
      return unpage(await fetcher<Page<AdminPayout> | AdminPayout[]>(`/admin/payouts?page=0&size=100${q}`));
    },
    async approve(id: string): Promise<void> {
      return fetcher<void>(`/admin/payouts/${id}/approve`, { method: 'POST' });
    },
    async cancel(id: string): Promise<void> {
      return fetcher<void>(`/admin/payouts/${id}/cancel`, { method: 'POST' });
    },
    // Backend MarkAsPaidDto expects `externalReference` (@NotBlank)
    async markPaid(id: string, reference: string): Promise<void> {
      return fetcher<void>(`/admin/payouts/${id}/paid`, {
        method: 'POST',
        body: JSON.stringify({ externalReference: reference }),
      });
    },
    async generate(): Promise<AdminPayout[]> {
      return fetcher<AdminPayout[]>('/admin/payouts/generate', { method: 'POST' });
    },
  },
};
