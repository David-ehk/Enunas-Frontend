import { fetcher } from '../fetcher';
import type { ApiOrder, ApiPage, ReturnReason, ShippingSnapshot, ShippingCalculationMethod, UpsellOfferResult } from '@/types/api';
import { toUpsellOffer, type UpsellOfferResponse } from '../upsellOfferAdapter';

// Mirrors backend OrderItemRequestDto
interface CreateOrderItemDto {
  listingId: number;
  quantity: number;
}

// Mirrors backend ShippingAddressDto exactly — same fields as UserAddressDto (see addressApi.ts)
// plus an optional phone. Not the saved-address shape: this is the ad-hoc, one-time-entry path.
export interface ShippingAddressDto {
  firstName: string;
  lastName: string;
  street: string;
  houseNumber: string;
  addressLine2?: string;
  postalCode: string;
  city: string;
  country: string;
  phone?: string;
}

// Mirrors backend CreateOrderDto. @ExactlyOneAddressSource on the backend enforces exactly one
// of shippingAddress / savedAddressId — never both, never neither.
export interface CreateOrderDto {
  items: CreateOrderItemDto[];
  shippingAddress?: ShippingAddressDto;
  savedAddressId?: number;
  notes?: string;
  discountCode?: string;
  // Never together with discountCode — the backend answers 422.
  upsellOfferId?: number;
  // The total the customer saw. If it is no longer true the backend answers 409 TOTAL_CHANGED and
  // creates no order. Not sent to the preview.
  expectedTotal?: number;
  // Missing means HOSTED, Mollie's own method list. Not sent to the preview.
  paymentMethod?: PaymentMethod;
  // JSON of Apple's payment token. Required with APPLE_PAY, rejected with anything else.
  applePayPaymentToken?: string;
}

export type PaymentMethod = 'HOSTED' | 'APPLE_PAY' | 'PAYPAL';

// Mirrors backend ReturnRequestDto
export interface ReturnRequestDto {
  orderItemId?: number;
  // Only together with orderItemId; omitted = every remaining unit of that line.
  quantity?: number;
  reason: ReturnReason;
  description?: string;
}

// A preview's shipping line has the exact same shape as an order's frozen snapshot — see
// ShippingSnapshot/ShippingCalculationMethod in @/types/api. Re-exported here so callers that
// only import from orderApi.ts (the preview call site) don't also need types/api.ts.
export type { ShippingSnapshot, ShippingCalculationMethod };
export type ShippingBreakdownLine = ShippingSnapshot;

export interface OrderPreviewItem {
  listingId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal?: number;
}

// Mirrors backend OrderPreviewResponseDto (POST /orders/preview). Runs the exact same pricing
// pipeline as POST /orders — guaranteed to match what gets charged — but does not reserve a
// discount code's usage; only the real order-creation call does that.
export interface OrderPreviewResponseDto {
  items: OrderPreviewItem[];
  subtotal: number;
  discountCode?: string;
  discountAmount?: number;
  upsellOfferId?: number | null;
  /** Gross, already included in discountAmount. */
  upsellDiscountAmount?: number | null;
  /** German; when set, the figures do NOT include the offer discount. */
  upsellError?: string | null;
  shippingBreakdown: ShippingBreakdownLine[];
  shippingTotal: number;
  total: number;
  currency: string;
}

const upsellOfferPath = (orderNumber: string) => `/orders/${encodeURIComponent(orderNumber)}/upsell-offer`;

export const orderApi = {
  async getMyOrders(page = 0, size = 10): Promise<ApiPage<ApiOrder>> {
    return fetcher<ApiPage<ApiOrder>>(`/orders/me?page=${page}&size=${size}`);
  },

  async getById(orderId: string | number): Promise<ApiOrder> {
    return fetcher<ApiOrder>(`/orders/${orderId}`);
  },

  /** Asks Mollie about a PENDING order and returns the order as it is then. Numeric id only. */
  async checkPayment(orderId: string | number): Promise<ApiOrder> {
    return fetcher<ApiOrder>(`/orders/${orderId}/payment-check`, { method: 'POST' });
  },

  // Mollie returns the customer to /orders/{orderNumber}/confirmation, but GET /orders/{id} only
  // accepts the numeric id — an order number answers 400. Resolve it through the customer's own
  // list instead; /orders/me is newest first, so a just-placed order is always on the first page.
  async getByOrderNumber(orderNumber: string): Promise<ApiOrder | null> {
    if (/^\d+$/.test(orderNumber)) return orderApi.getById(orderNumber);
    const page = await orderApi.getMyOrders(0, 20);
    return page.content.find((o) => o.orderNumber === orderNumber) ?? null;
  },

  async create(dto: CreateOrderDto): Promise<ApiOrder> {
    return fetcher<ApiOrder>('/orders', { method: 'POST', body: JSON.stringify(dto) });
  },

  // Same body as create() — runs the identical pricing pipeline so the checkout summary it
  // renders is guaranteed to match what create() actually charges.
  async preview(dto: CreateOrderDto): Promise<OrderPreviewResponseDto> {
    return fetcher<OrderPreviewResponseDto>('/orders/preview', { method: 'POST', body: JSON.stringify(dto) });
  },

  // Apple's merchant session, handed unchanged to completeMerchantValidation.
  async applePaySession(validationUrl: string): Promise<unknown> {
    return fetcher<unknown>('/checkout/apple-pay/session', {
      method: 'POST',
      body: JSON.stringify({ validationUrl }),
    });
  },

  // Idempotent: the first call for a paid order rolls once, later calls return the stored result.
  async rollUpsellOffer(orderNumber: string): Promise<UpsellOfferResult> {
    return toUpsellOffer(await fetcher<UpsellOfferResponse>(upsellOfferPath(orderNumber), { method: 'POST' }));
  },

  // 404 when the order was never rolled.
  async getUpsellOffer(orderNumber: string): Promise<UpsellOfferResult> {
    return toUpsellOffer(await fetcher<UpsellOfferResponse>(upsellOfferPath(orderNumber)));
  },

  async requestReturn(orderId: string | number, dto: ReturnRequestDto): Promise<ApiOrder> {
    return fetcher<ApiOrder>(`/orders/${orderId}/return`, {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },
};
