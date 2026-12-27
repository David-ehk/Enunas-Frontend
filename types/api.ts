export type UserRole = 'CUSTOMER' | 'BRAND_PARTNER' | 'ADMIN';
import type { ChartKind, ProductFit, SizeChart } from '@/lib/sizeChart';

export type BrandStatus = 'PENDING' | 'PENDING_REVIEW' | 'APPROVED' | 'ACTIVE' | 'REJECTED' | 'VERIFIED' | 'SUSPENDED';
// The backend returns ACTIVE for a live product — APPROVED is a lifecycle event
// (POST /admin/products/{id}/approve), not a resting state. Both are accepted
// here; use isProductLive() rather than comparing to a single literal.
export type ProductStatus = 'PENDING' | 'ACTIVE' | 'APPROVED' | 'REJECTED' | 'HIDDEN' | 'ARCHIVED';

// Exact backend OrderStatus enum values — PROCESSING does not exist in the backend.
export type OrderStatus =
  | 'PENDING' | 'PAID' | 'SHIPPED' | 'PARTIALLY_SHIPPED' | 'DELIVERED'
  | 'SHIPPING_PROBLEM' | 'AWAITING_ADMIN' | 'MANUAL_REVIEW'
  | 'RETURN_REQUESTED' | 'RETURN_APPROVED' | 'RETURN_RECEIVED'
  | 'REFUNDED' | 'CANCELLED';

// Exact backend CancelReason enum values for POST /admin/orders/{id}/cancel.
export type CancelReason = 'FRAUD_SUSPICION' | 'OUT_OF_STOCK' | 'CUSTOMER_REQUEST' | 'TECHNICAL_ERROR' | 'OTHER';

// Per-item cancellation state for the admin per-item cancel feature.
export type CancellationState = 'ACTIVE' | 'PENDING' | 'CANCELLED';

// Exact backend ReturnReason enum values.
export type ReturnReason =
  | 'WRONG_SIZE' | 'WRONG_COLOR' | 'DAMAGED' | 'DEFECTIVE'
  | 'NOT_AS_DESCRIBED' | 'NO_LONGER_WANTED' | 'OTHER';

// ── Returns ──────────────────────────────────────────────────────────────────
// A return belongs to a BRAND, not to an order. One order can carry several
// returns — one per brand whose items are going back — each with its own
// lifecycle, ship-to snapshot, approval and refund. There is no such thing as
// "the order's return".
//
// Verified against backend source (controllers, DTOs, enums, migration V17).
export type ReturnStatus = 'REQUESTED' | 'APPROVED' | 'RECEIVED' | 'REFUNDED';

// Only PENDING and UPLOADED_BY_BRAND are currently reachable.
export type ReturnLabelStatus = 'PENDING' | 'UPLOADED_BY_BRAND' | 'GENERATED' | 'FAILED';

// The money side of a return, separate from its physical `status`. null = not released yet.
// A released refund only becomes REFUNDED once Mollie confirms it (webhook).
export type ReturnRefundState = 'PENDING' | 'REFUNDED' | 'FAILED';

// One order line on a return — a return can carry only some units of a line.
export interface ReturnItemRef {
  orderItemId: string | number;
  quantityReturned: number;
}

// Mirrors backend ReturnSummaryDto exactly.
export interface ReturnSummary {
  id: string;
  returnNumber: string;
  status: ReturnStatus;
  brandId: string;
  brandName: string;
  reason?: ReturnReason | string;
  description?: string;
  // Frozen at request time. Read-only forever — it must keep showing the address
  // that was current then, even after the brand edits its warehouse.
  shipToAddress: string;
  // Item IDs referencing OrderResponseDto.items — NOT embedded line items.
  // Kept by the backend for compatibility; for quantities use `items`.
  orderItemIds: string[];
  // Units per order line on this return. Absent on backends before partial returns
  // (then every listed line counts as fully returned). Resolve via toReturnsWithOrder().
  items?: ReturnItemRef[];
  // Total (items + shipping) once the refund is released.
  refundAmount?: number | null;
  refundItemsAmount?: number | null;
  refundShippingAmount?: number | null;
  refundState?: ReturnRefundState | null;
  receivedBy?: 'BRAND' | 'ADMIN' | null;
  // Admin views only — null for customer and brand views.
  refundOverrideReason?: string | null;
  requestedAt?: string;
  approvedAt?: string;
  receivedAt?: string | null;
  refundedAt?: string;
  // The customer's own return parcel (PUT /orders/{id}/returns/{n}/shipment). postage only on
  // faulty-goods reasons; refundPostageAmount is what the admin chose to pay back on release.
  customerCarrier?: string | null;
  customerTrackingNumber?: string | null;
  customerPostageCost?: number | null;
  customerShipmentAt?: string | null;
  refundPostageAmount?: number | null;
  labelStatus?: ReturnLabelStatus;
  labelCarrier?: string;
  labelTrackingNumber?: string;
  labelUrl?: string;
}

// A ReturnSummary joined to its parent order's context. Components consume this
// so they never reach back into the order to work out what a return contains.
export interface ReturnWithOrder extends ReturnSummary {
  orderId: string;
  orderNumber?: string;
  buyerEmail?: string;
  currency: string;
  // This return's order lines, resolved against the parent order, each with the units on
  // this return. (Not named `items`: that is the backend's own ReturnItemRef[] field.)
  lines: ReturnLine[];
}

export type ReturnLine = ApiOrderItem & { quantityReturned: number };

// GET /admin/returns/{returnNumber}/refund-preview — read-only, exactly what release sends.
export interface RefundPreviewLine {
  orderItemId: number;
  productName: string;
  color?: string | null;
  size?: string | null;
  unitsReturned: number;
  unitsOrdered: number;
  amount: number;
}

export interface RefundPreview {
  returnNumber: string;
  returnStatus: ReturnStatus;
  refundState: ReturnRefundState | null;
  brandId: number;
  brandName: string;
  lines: RefundPreviewLine[];
  itemsAmount: number;
  shippingAmount: number;
  total: number;
  // false = not released yet (what WILL be sent); true = released (what WAS sent).
  stored: boolean;
  // Return postage the customer entered (faulty goods only). Not in `total` until the admin
  // releases with reimbursePostage; once stored, postageAmount is the part of `total` it took.
  postageClaimed?: number | null;
  postageAmount?: number | null;
}

// GET /admin/orders/{orderId}/refund-preview — one entry per brand return not yet REFUNDED.
export interface OrderRefundPreview {
  orderId: number;
  orderNumber: string;
  returns: RefundPreview[];
  total: number;
}

// GET /admin/refunds?state=… rows (RefundOverviewRowDto).
export type RefundDashboardState = 'DUE' | 'IN_PROGRESS' | 'PENDING' | 'FAILED' | 'REFUNDED';

export interface RefundOverviewRow {
  returnNumber: string;
  orderNumber: string;
  brandId: number;
  brandName: string;
  state: RefundDashboardState;
  // null on legacy orders without per-item prices → manual refund needed.
  itemsAmount: number | null;
  shippingAmount: number | null;
  total: number | null;
  releasedBy?: string | null;
  overrideReason?: string | null;
  claimKey?: string | null;
  refundTransactionId?: string | null;
  receivedAt?: string | null;
  receivedBy?: 'BRAND' | 'ADMIN' | null;
  claimedAt?: string | null;
  refundedAt?: string | null;
}

export type ReconcileRefundAction = 'RECORD' | 'RELEASE' | 'REFRESH';

// Spring Page<T> wrapper shape.
export interface ApiPage<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface ApiUser {
  id: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

// Mirrors backend CustomerResponseDto.
export interface ApiCustomer {
  id: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  username?: string;
  profileImageUrl?: string;
  country?: string;
  city?: string;
  preferredSizeTop?: string;
  preferredSizeBottom?: string;
  preferredSizeShoes?: string;
  heightCm?: number;
  weightKg?: number;
  preferredStyles?: string[];
  favoriteBrands?: string[];
  favoriteCategories?: string[];
  totalOrders?: number;
  totalSpent?: number;
  createdAt?: string;
}

// Mirrors backend UserAddressResponseDto. No `phone` — the address book does not carry one;
// only the ad-hoc ShippingAddressDto embedded in an order does. See lib/api/modules/orderApi.ts.
export interface ApiUserAddress {
  id: number;
  firstName: string;
  lastName: string;
  street: string;
  houseNumber: string;
  addressLine2?: string | null;
  postalCode: string;
  city: string;
  country: string;
  // Wire key is literally "isDefault" — backend pins this via an explicit @JsonProperty
  // to avoid Jackson double-serializing a boolean field named "isDefault"/"defaultAddress".
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

// One real backend ProductVariantResponseDto row. `colours`/`sizes` on ApiProduct are flattened
// views for filters and swatches; this keeps the per-variant facts those views drop — above all
// stockQuantity, without which the storefront cannot tell a sold-out size from an available one.
export interface ApiProductVariant {
  id: number;
  sku: string;
  color: string;
  colorFamily?: string;
  /** ProductColor id this variant belongs to — the join key for colourway-specific images.
   *  Absent on mock/pre-connect data. */
  colorId?: number;
  size: string;
  stockQuantity: number;
  weightGrams?: number;
}

// One colourway of a product (backend ProductColorDto). The swatch source and the
// image-colour picker source in the vendor dashboard. `color` is the display name / enum
// value (e.g. "BLACK"); `colorFamily` the coarse family used for the hex swatch.
export interface ApiProductColor {
  id: number;
  color: string;
  colorFamily?: string;
  sku?: string;
}

// A product image with its colourway link. `productColorId === null` means the image is
// shared — shown for every colourway. Used by the PDP gallery filter and the dashboard's
// grouped upload panel.
export interface ApiProductImageObject {
  url: string;
  productColorId: number | null;
  primary: boolean;
}

// One "Vervollständige den Look" reference. The backend used to 500 when a referenced product
// had no sellable listing; it now returns the card with `price: null`. Null means "not currently
// buyable" — render the card without a price and without any add-to-cart affordance, never as
// €0 or €null.
export interface ApiCompleteTheLookItem {
  id: string;
  name: string;
  brandName?: string;
  slug?: string;
  price: number | null;
  /** Pre-discount price of the same listing `price` came from; null when not on sale. */
  originalPrice?: number | null;
  images: string[];
}

export interface ProductSafety {
  manufacturerName: string | null;
  manufacturerAddress: string | null;
  manufacturerEmail: string | null;
  euResponsibleName: string | null;
  euResponsibleAddress: string | null;
  euResponsibleEmail: string | null;
  safetyInformation: string | null;
  complete: boolean;
}

export interface SafetyIncompleteRow {
  productId: number;
  productName: string;
  brandId: number;
  brandName: string;
  missingFields: string[];
  safetyReminderSentAt: string | null;
}

export interface ApiProduct {
  id: string;
  name: string;
  brandName: string;
  /** Brand's collection for this product, e.g. "Herbst 2026". Null when unset. */
  collectionName?: string | null;
  /** Brand's story behind the product. Null when the brand wrote none — genuinely optional. */
  inspirationStory?: string | null;
  /** Brand-set release date. Null when unset. */
  releaseDate?: string | null;
  /** True while the product is published but not yet released. `price`/`originalPrice` are null,
   *  `releaseDate` is in the future, and POST /orders for its listing returns 409. */
  preview?: boolean;
  sku: string;
  slug: string;
  description?: string;
  price: number;
  // The backend sets ProductResponseDto.price to null when the product has no active listing,
  // so this is the storefront's "can it be sold" signal — and unlike /products/{id}/listings it
  // needs no auth token, so it works for anonymous visitors too. When false, `price` is a
  // meaningless 0 placeholder and must never be rendered.
  available: boolean;
  currency?: string;
  category: string;
  subcategory?: string;
  /** Garment type, e.g. HOODIE or PANTS. The live `category` only says CLOTHING. */
  productType?: string;
  /** Where it is worn, e.g. TOP, BOTTOM or OUTERWEAR. */
  outfitSlot?: string;
  gender?: string;
  /** TOP or BOTTOM; null until the brand sets it. */
  garmentKind?: ChartKind | null;
  fit?: ProductFit | null;
  /** Only the chart attached to this product. */
  sizeChartId?: number | null;
  /** The chart that applies. Filled on detail routes, null in lists. Null on a detail page: use the generic chart. */
  sizeChart?: SizeChart | null;
  /** GPSR data resolved by the backend. Detail responses only; null in lists. */
  productSafety?: ProductSafety | null;
  producerGuaranteeYears?: number | null;
  images: string[];
  /** Same images as `images`, but each carrying its colourway link + primary flag. Present only
   *  once the backend returns per-image colour metadata; consumers that only need URLs keep
   *  using `images`. The PDP gallery filters this by the selected colour. */
  imageObjects?: ApiProductImageObject[];
  video?: ProductVideo;
  colours: { id?: string; hex: string; name: string; colorFamily?: string }[];
  /** Backend colourways (`colors[]`), carrying the real ProductColor ids. Absent on
   *  mock/pre-connect data — fall back to `colours` (name-keyed) then. */
  colors?: ApiProductColor[];
  sizes: string[];
  /** Real backend variants, carrying per-variant stock. Absent only for mock/pre-connect data. */
  variants?: ApiProductVariant[];
  /** Brand-configured return window in days. Backend default is 14 — never assume 30. */
  returnPeriodDays?: number;
  catalogue?: string[];
  status: ProductStatus;
  createdAt: string;
  details?: { material?: string; care?: string; origin?: string };
  /** Absent when the brand has not curated a look for this product. */
  completeTheLookProducts?: ApiCompleteTheLookItem[];
  /** Whether the brand curates its own look for this product instead of the category fallback. */
  completeTheLookEnabled?: boolean;
  /**
   * Pre-discount price, set only while a sale is running. `price` is always the effective one.
   * Null whenever there is no markdown — see RawProductResponse.originalPrice for backend status.
   */
  originalPrice?: number | null;
}

// Mirrors backend OrderItemResponseDto.
// All fields are optional — the backend returns priceAtPurchase/productName/listingId, not
// price/name/productId. Legacy admin views that read price/name will see undefined at runtime.
export interface ApiOrderItem {
  id: string;
  quantity: number;
  // Backend fields from OrderItemResponseDto
  listingId?: number;
  productName?: string;
  variantSku?: string;
  variantColor?: string;
  variantSize?: string;
  priceAtPurchase?: number;
  discountPriceAtPurchase?: number;
  lineTotal?: number;
  // Purchase-time thumbnail, frozen at order creation from the ordered colourway's own cover
  // image, falling back to the product's shared cover — never to a different colourway's photo
  // (a wrong-colourway photo reads as a picking error, which is worse than no photo).
  // Null/absent on rows predating the snapshot column and on lines whose product had no image
  // at purchase; there is no backfill. Render the placeholder, never a substitute image.
  imageUrl?: string | null;
  // Per-item cancellation state (admin per-item cancel). Absent/undefined on orders predating
  // this feature and on brand-scoped views for the two fields marked below — treat as ACTIVE.
  cancellationState?: CancellationState;
  // Set from the moment the item is claimed for cancellation (state PENDING or CANCELLED).
  cancelledAt?: string | null;
  cancellationReason?: CancelReason | null;
  // Mollie refund id once CANCELLED. Never present on brand-scoped order views.
  refundTransactionId?: string | null;
  // Needed to reconcile a stuck PENDING claim. Never present on brand-scoped order views.
  cancellationClaimKey?: string | null;
  // Brand-scoped views: the customer withdrew this item, and the brand answered "not shipped".
  // Absent on older backends, which means false.
  withdrawn?: boolean;
  notShippedConfirmed?: boolean;
  // Legacy fields — not returned by the backend; present only in pre-connect mock data.
  productId?: string;
  name?: string;
  price?: number;
  size?: string;
  color?: string;
}

// Why a shipping line has the amount it has: the brand has no config and the platform fallback
// applied (GLOBAL_DEFAULT), the brand's own positive flat rate applied (BRAND_FLAT_RATE), or the
// brand explicitly configured €0.00 (BRAND_FREE_SHIPPING).
export type ShippingCalculationMethod = 'GLOBAL_DEFAULT' | 'BRAND_FLAT_RATE' | 'BRAND_FREE_SHIPPING' | 'BRAND_FREE_SHIPPING_THRESHOLD';

// One brand's shipping line — a cart/order spanning multiple brands gets one of these per
// brand, charged independently; never merged into a single flat fee. On an order this is
// frozen at checkout: even if the brand's rate changes later, the order keeps showing what
// was actually charged.
export interface ShippingSnapshot {
  brandId: number | string;
  brandName: string;
  amount: number;
  currency: string;
  calculationMethod: ShippingCalculationMethod;
}

// One brand's fulfilment state on an order. A multi-brand order gets one row per brand, each
// shipping independently.
export type OrderShipmentStatus = 'AWAITING_SHIPMENT' | 'SHIPPED' | 'PROBLEM';

// carrier/trackingNumber are null when an admin marked the whole order shipped rather than the
// brand confirming its own dispatch. shippedAt is guaranteed non-null whenever status is
// SHIPPED — a database constraint (migration V29) enforces it, so never guard that pairing.
export interface ApiOrderShipment {
  brandId: number | string;
  brandName: string;
  status: OrderShipmentStatus | string;
  shippedAt?: string;
  carrier?: string | null;
  trackingNumber?: string | null;
  problemDescription?: string | null;
  problemReportedAt?: string | null;
}

// Mirrors backend OrderResponseDto.
// `total` is the canonical backend field. `totalAmount` is not returned by the backend;
// treat it as always undefined when reading real API responses.
export interface ApiOrder {
  id: string;
  status: OrderStatus | string;
  currency: string;
  items: ApiOrderItem[];
  shippingAddress?: {
    fullName?: string;
    firstName?: string;
    lastName?: string;
    street?: string;
    street2?: string;
    houseNumber?: string;
    addressLine2?: string;
    city?: string;
    postalCode?: string;
    country?: string;
    state?: string;
    phone?: string;
  };
  trackingNumber?: string;
  createdAt: string;
  updatedAt?: string;
  /** true: unpaid, and the customer chose a bank transfer. null in brand views and in the answer to POST /orders. */
  awaitingBankTransfer?: boolean | null;
  // Backend canonical fields
  orderNumber?: string;
  /** The buyer's user id (AdminCustomer.userId), not the customer id. */
  buyerId?: string;
  buyerEmail?: string;
  total?: number;
  subtotal?: number;
  shippingTotal?: number;
  // Frozen at checkout, one entry per brand in the order. Empty/undefined means "no data" —
  // orders placed before the shipping feature shipped (no backfill) — never treat that as
  // "free shipping".
  shippingSnapshots?: ShippingSnapshot[];
  // One row per brand on the order. Absent on orders that predate per-brand fulfilment.
  shipments?: ApiOrderShipment[];
  discountCode?: string;
  discountAmount?: number;
  discountPercent?: number;
  // Set only when the post-purchase offer was used. discountCode is then null and
  // discountAmount equals upsellDiscountAmount.
  upsellOfferId?: number | null;
  upsellDiscountAmount?: number | null;
  /** Admin only: Enunas' net commission without and with the offer's discount. */
  upsellMargin?: { commissionBefore: number; commissionAfter: number } | null;
  notes?: string;
  checkoutUrl?: string;
  // Canonical returns model: one entry per brand returning items on this order.
  // Source of truth for ALL return UI.
  returns?: ReturnSummary[];
  /** @deprecated Backwards-compatibility scalars, populated by the backend only
   *  when returns.length === 1. Never read these — use `returns[]`. */
  returnNumber?: string;
  /** @deprecated use `returns[].reason` */
  returnReason?: string;
  /** @deprecated use `returns[].description` */
  returnDescription?: string;
  /** @deprecated use `returns[].requestedAt` */
  returnRequestedAt?: string;
  /** @deprecated use `returns[].shipToAddress` — the frozen per-brand snapshot */
  returnShipToAddress?: string;
  // Legacy field — not returned by backend. Admin/vendor views using this see undefined.
  totalAmount?: number;
  // Payment timestamp — null = never charged. Changed from status=CANCELLED meaning.
  paidAt?: string | null;
  // Reason for cancellation (admin cancel via POST /admin/orders/{id}/cancel).
  cancellationReason?: CancelReason | null;
  // Mollie refund transaction ID when admin cancels a PAID order.
  refundTransactionId?: string | null;
}

// A post-purchase offer that passed toUpsellOffer(): complete, with a product to show.
export interface LiveOffer {
  offerId: number;
  percent: number;
  product: ApiProduct;
  listingId: number;
  // Both are for ONE unit of listingId.
  listPrice: number;
  offerPrice: number;
  /** Monotonic time (performance.now()) at which it expires; already past for an expired one. */
  deadline: number;
  /** Full length of the offer window, for the progress bar only. */
  windowMs: number;
}

// 'pending' = not eligible yet (ask again); null = there is no offer to show.
export type UpsellOfferResult = LiveOffer | 'pending' | null;

export interface ApiWardrobeItem {
  id: string;
  userId: string;
  product: ApiProduct;
  addedAt: string;
}

export interface ManufacturerContact {
  manufacturerName?: string | null;
  manufacturerAddress?: string | null;
  manufacturerEmail?: string | null;
  euResponsibleName?: string | null;
  euResponsibleAddress?: string | null;
  euResponsibleEmail?: string | null;
}

export interface SellerIdentity {
  sellerType?: 'INDIVIDUAL' | 'ENTITY' | null;
  dateOfBirth?: string | null;
  taxIdentificationNumber?: string | null;
  businessRegistrationNumber?: string | null;
}

// null shippingCost = platform default, 0 = free shipping, > 0 = flat rate.
export interface ShippingProfile {
  shippingCost: number | null;
  freeShippingThreshold: number | null;
  originCountry: string | null;
  avgShippingDays: number | null; // set by the brand, read-only for admins
}

export interface ApiBrandPartner extends ManufacturerContact, SellerIdentity {
  userEmail?: string;
  id: string;
  userId: string;
  brandName: string;
  email: string;
  status: BrandStatus;
  isDomestic: boolean;
  createdAt: string;
  legalName?: string;
  addressStreet?: string;
  addressPostalCode?: string;
  addressCity?: string;
  addressCountry?: string;
  vatId?: string;
  taxNumber?: string;
  updatedAt?: string;
  // Only on the brand's own profile (GET/PATCH /brandpartner/me).
  shippingProfile?: ShippingProfile;
  // GPSR defaults still missing, as the backend's create gate sees them; [] = complete.
  // Absent on older backends: read it through safetyDefaultsStatus, never directly.
  missingSafetyDefaults?: string[];
  // Public-facing brand profile — shown wherever the storefront surfaces the
  // brand (marken pages, brand hero). Editable via PATCH /brandpartner/me.
  description?: string;
  logoUrl?: string;
  heroImageUrl?: string;
  websiteUrl?: string;
  instagramHandle?: string;
  tiktokHandle?: string;
  contactEmail?: string;
  // Return (warehouse) address — deliberately separate from the legal/company
  // address above. When these are blank the platform falls back to the
  // registered business address (see effectiveReturnAddress). Field names
  // verified against GET/PATCH /brandpartner/me (03 Sep 2026).
  returnRecipient?: string;
  returnStreet?: string;
  returnPostalCode?: string;
  returnCity?: string;
  returnCountry?: string;
  returnInstructions?: string;
  // Read-only: the return address the storefront actually shows — the fields
  // above joined, or the business address when they are blank.
  effectiveReturnAddress?: string;
}

export interface BrandOrder {
  id: string;
  createdAt: string;
  totalAmount: number;
  status: 'PENDING' | 'PAID' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | string;
  // Reason for cancellation (admin cancel via POST /admin/orders/{id}/cancel).
  // Brand-scoped order never includes refundTransactionId.
  cancellationReason?: CancelReason | null;
}

// Mirrors backend BrandPartnerResponseDto (email comes as userEmail/contactEmail).
// iban/bankAccountHolder are NOT echoed by the backend — kept optional for local display
// after the admin saves a payout profile.
export interface AdminBrand extends ManufacturerContact, SellerIdentity {
  id: string;
  brandName: string;
  email?: string;
  userEmail?: string;
  contactEmail?: string;
  status: BrandStatus;
  productsCount?: number;
  createdAt?: string;
  iban?: string;
  bankAccountHolder?: string;
  legalName?: string;
  addressStreet?: string;
  addressPostalCode?: string;
  addressCity?: string;
  addressCountry?: string;
  vatId?: string;
  vatIdVerifiedAt?: string | null;
  vatIdVerificationResult?: string | null;
  taxNumber?: string;
  domestic?: boolean;
  euBrand?: boolean;
  updatedAt?: string;
  // Sent by GET /admin/brands and the shipping-profile PATCH. Absent means "not delivered", so never
  // overwrite a stored profile with a missing one.
  shippingProfile?: ShippingProfile;
}

export interface AdminCustomer {
  id: string;
  userId?: string;
  firstName: string;
  lastName: string;
  email: string;
  country?: string;
  /** Paid orders over all time, cancelled ones not counted. */
  totalOrders: number;
  createdAt?: string;
  status?: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED' | string;
}

// Mirrors backend PayoutResponseDto.
export interface AdminPayout {
  id: string;
  brandPartnerId?: number;
  // Which ledger stream this transfer covers — REVENUE (product/commission-side net) or
  // SHIPPING (shipping money collected on the brand's behalf). Every payout-generation cycle
  // can produce up to one of each per brand, as two separate bank transfers.
  type: 'REVENUE' | 'SHIPPING' | string;
  amount: number;
  debtAbsorbed?: number;
  status: 'PENDING' | 'APPROVED' | 'PAID' | 'CANCELLED' | string;
  iban?: string;
  bankAccountHolder?: string;
  currency: string;
  createdAt: string;
  approvedAt?: string;
  paidAt?: string;
  externalReference?: string;
}

// Mirrors backend PayoutDashboardDto.
export interface PayoutDashboard {
  pendingCount?: number;
  pendingTotal?: number;
  approvedCount?: number;
  approvedTotal?: number;
  paidCount?: number;
  paidTotal?: number;
  negativeBrands?: { brandPartnerId: number; outstandingDebt: number; payoutBalance: number }[];
}

export interface AdminApiVariant {
  id: string;
  color?: string;
  colorFamily?: string;
  /** ProductColor id — groups variants (and colourway-specific images) by colourway. */
  colorId?: number;
  size?: string;
  sku?: string;
  stockQuantity?: number;
  weightGrams?: number;
}

// `variants` is omitted from the base and redeclared below: the admin/vendor views use the
// looser AdminApiVariant shape (string ids, all fields optional), which is not assignable to the
// storefront's stricter ApiProductVariant.
export interface AdminApiProduct extends Omit<ApiProduct, 'status' | 'variants'> {
  // `preview` inherited from ApiProduct — the admin product list badges it.
  status: string;
  brandId?: string;
  gender?: string;
  material?: string;
  careInstructions?: string;
  collectionName?: string;
  originCountry?: string;
  inspirationStory?: string;
  catalogueCategory?: string | string[];
  creatorEmail?: string;
  creatorId?: string;
  releaseDate?: string;
  returnPeriodDays?: number;
  updatedAt?: string;
  variants?: AdminApiVariant[];
}

export type PriceInputMode = 'GROSS' | 'NET';

// Mirrors backend ListingResponseDto — Listings sind pro Variante;
// price/discountPrice sind die BRUTTO-Werte, *Net/*Vat liefern die Aufschlüsselung.
export interface ApiListing {
  id: string;
  productId?: string;
  productName?: string;
  variantId?: number;
  variantSku?: string;
  variantColor?: string;
  variantColorFamily?: string;
  variantSize?: string;
  variantStockQuantity?: number;
  price: number;
  discountPrice?: number;
  /**
   * Server-computed price pair, added alongside price/discountPrice. `currentPrice` is what the
   * customer pays and `originalPrice` is the strike-through — non-null is itself the "on sale"
   * signal, exactly as on ProductResponseDto. Prefer these over re-deriving from
   * price/discountPrice: the backend owns the rule (date windows, drop dates) and a client copy
   * of it silently diverges. Optional so a stale/other-environment response still works.
   */
  currentPrice?: number;
  originalPrice?: number | null;
  priceInputMode?: PriceInputMode;
  priceNet?: number;
  priceGross?: number;
  priceVat?: number;
  discountPriceNet?: number;
  discountPriceGross?: number;
  discountPriceVat?: number;
  currency?: string;
  active?: boolean;
  region?: string;
  dropDate?: string;
  availableFrom?: string;
  availableUntil?: string;
  createdAt: string;
}

// Mirrors backend ProductImageResponseDto — das URL-Feld heißt `imageUrl`.
export interface ApiProductImage {
  id: string;
  imageUrl: string;
  altText?: string;
  primary?: boolean;
  displayOrder?: number;
  createdAt?: string;
  /** ProductColor id this image is tagged to; null/absent = shared (shown for every colourway). */
  productColorId?: number | null;
  /** Display name of the tagged colourway, echoed by the backend for convenience. */
  color?: string | null;
}

export interface ApiProductVideo {
  id: string
  videoUrl: string
  thumbnailUrl?: string | null
}

/** A product video as the shop shows it. */
export interface ProductVideo {
  url: string
  poster?: string
}

export type DiscountType = 'ADMIN' | 'BRAND';

export interface DiscountResponse {
  id: number;
  code: string;
  type: DiscountType;
  percent: number;
  brandId: number | null;
  brandName?: string;
  validFrom: string | null;
  validUntil: string | null;
  maxUses: number | null;
  usedCount: number;
  active: boolean;
  /** Enunas' decision on a brand's code. Missing from a backend without approval, like version. */
  approvalStatus?: 'WAITING' | 'APPROVED' | 'REJECTED' | 'BLOCKED';
  rejectionReason?: string | null;
  version?: number;
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDiscountRequest {
  code: string;
  percent: number;
  validFrom?: string | null;
  validUntil?: string | null;
  maxUses?: number | null;
  active: boolean;
}

export interface UpdateDiscountRequest {
  percent?: number;
  validFrom?: string | null;
  validUntil?: string | null;
  maxUses?: number | null;
  active?: boolean;
}

// ── Storefront curation (Schaufenster) ─────────────────────────────────────────

export type Segment = 'streetwear' | 'cultural' | 'athleisure' | 'experimental' | 'star';

/** Ids are strings here; product objects carry numeric ids from the API, so compare via String(). */
export interface CurationData {
  trendy: string[];
  drops: string[];
  recommendations: Record<Segment, string[]>;
  cartUpsell?: string[];
}
