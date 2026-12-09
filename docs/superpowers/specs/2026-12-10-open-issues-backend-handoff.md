# Backend handoff: open issues from the company brain

Date: 2026-12-10 · Design: `C:\dev\enunas\docs\superpowers\specs\2026-12-10-open-issues-design.md`
(read it first; this file is the backend part only) · Backend repo:
`C:\Users\david\OneDrive\Desktop\EnunasBackend` · Issues: Obsidian vault `12_ISSUES/ISS-xxxx`.

Frontend status: none of the frontend parts are built yet. Each item says which frontend change
depends on it and in what order the two must ship.

## 0. Before you start

- The working tree has **uncommitted work** for ISS-0029 (reset code bound to the account, `V50`)
  and ISS-0017 (test step in `deploy.yml`) plus the Spring Boot bump to **4.1.3** (ISS-0016).
  Review it, finish it (§1, §2), run the **full** suite with Docker running, commit. Do not redo it.
- Tests first, as the backend `CLAUDE.md` says. Next migration number after `V50`.
- ISS-0034 item 7: `OrderService` is over 2,000 lines. New order-related features (withdrawal, §3)
  go into their own services.

## Decisions (product owner, 2026-12-09/10)

- Payout hold stays at 7 days (owner pays brands manually once a month). No change.
- No guest checkout. Newsletter postponed. Commission stays.
- Withdrawal function: build now, lawyer reviews the wording later. Before shipment it cancels and refunds.
- Free-shipping threshold per brand, set by the **admin** only. A return never charges shipping afterwards.
- Missing product-safety data blocks approval of new products; existing ones get a list + 14 days.
- An upsell product is never offered to the same customer twice.
- Uploaded image originals stay private; a resized copy is served.
- Tax identity fields optional until the tax adviser confirms; switchable by a property.

## Build order

| # | Item | Issue | Frontend dependency |
|---|---|---|---|
| 1 | Reset code bound to account | 0029 | **Frontend deploys first** (sends `email`), then backend |
| 2 | Tests before deploy, health endpoint | 0017, 0016 | none |
| 3 | Withdrawal function | 0013 | frontend builds against these endpoints |
| 4 | Product safety + warranty fields | 0025, 0026 | frontend shows the new DTO block |
| 5 | Free-shipping threshold | 0021 | cart reads the new brand field; old frontend unaffected |
| 6 | Tax identity, VAT check, PStTG export | 0023, 0024 | vendor and admin forms |
| 7 | Upsell: never twice, `offeredAt` | 0031, 0032 | frontend falls back to 10 min without `offeredAt` |
| 8 | Image resize after upload | 0033 | none |
| 9 | Docs and cleanups | 0011, 0034 | none |

Every new field is additive: old frontends keep working.

---

## 1. ISS-0029 Reset code bound to the account (finish)

In the working tree already: `ResetPasswordDto.email` (`@NotBlank @Email`), hashed code, lookup by
email, 5 wrong tries burn the code, single error text, `V50__password_reset_attempts.sql`.

Check before commit:
- `forgotPassword` for an unknown email still answers 200 (no account enumeration).
- A new `forgotPassword` resets `passwordResetAttempts` to 0 (it does) and replaces the old hash.
- `noRollbackFor = IllegalArgumentException.class` really persists the counter: integration test
  with 5 wrong codes, then the right code → rejected.
- Codes are compared with `passwordEncoder.matches`; tests must not assert on the stored value.

**Deploy order:** the frontend change (send `email`) ships first. Jackson ignores the unknown field
on the current backend. Then deploy this. Confirm with the owner that the frontend is live first.

## 2. ISS-0017 / ISS-0016 Tests, health, Spring Boot 4.1.3

- Keep the new `Run tests` step in `deploy.yml`. Make sure Testcontainers works on the runner
  (`ubuntu-latest` has Docker).
- Add `spring-boot-starter-actuator`. Expose only `health`, no details:
  `management.endpoints.web.exposure.include: health`, `management.endpoint.health.show-details: never`.
  Permit `GET /actuator/health` in `SecurityConfiguration`. Exclude it from the `global` rate-limit rule.
- Commit the 4.1.3 bump with this. Update `backend/CLAUDE.md` (done in the tree).
- Owner tasks, not code (tell the owner when done): confirm RDS automated backups, test one restore,
  set an external uptime check on `https://api.enunas.com/actuator/health`.

## 3. ISS-0013 Withdrawal function (§ 356a BGB), new `withdrawal/` package

Both endpoints are **public** (no auth), under the existing `/public/**` permitAll. Add a rate-limit
rule `withdrawal: { limit: 10, window: 15m }` for lookup and `withdrawal-submit: { limit: 5, window: 1h }`.

### 3.1 `POST /public/withdrawals/lookup`

```json
{ "orderNumber": "ENS-… (existing `generateOrderNumber` format)", "email": "kundin@example.de" }
```

| Rule | Response |
|---|---|
| order not found, or email does not match the order's buyer email (normalized) | 404, same body for both |
| order not paid yet (no payment) | 409 `"Diese Bestellung ist noch nicht bezahlt."` |
| ok | 200 `WithdrawalLookupDto` |

`WithdrawalLookupDto`: `orderNumber`, `orderedAt`, `items[]` with `itemId`, `productName`, `brandName`,
`size`, `color`, `quantity`, `status` (`NOT_SHIPPED` \| `SHIPPED` \| `DELIVERED`), `withdrawable`
(bool), `deadline` (date or null before delivery), `reasonNotWithdrawable` (null \|
`"DEADLINE_PASSED"` \| `"ALREADY_WITHDRAWN"` \| `"ALREADY_RETURNED"` \| `"CANCELLED"`).

Window: an item is withdrawable from payment until 14 days after **its** delivery (`delivered_at` of
the order or the brand shipment, whichever the code uses for the existing return window; reuse that
calculation, do not write a second one).

### 3.2 `POST /public/withdrawals`

```json
{ "orderNumber": "ENS-… (existing `generateOrderNumber` format)", "email": "kundin@example.de", "itemIds": [41, 42], "note": "optional, max 1000" }
```

| Rule | Response |
|---|---|
| lookup rules above fail | same answers as lookup |
| `itemIds` empty, or an id not on this order | 400 |
| an item not withdrawable | 409 with `reasonNotWithdrawable` per item |
| ok | 201 `WithdrawalReceiptDto` |

On success, in one transaction:
1. Insert `withdrawal_declaration` (`id`, `order_id`, `email`, `received_at` (timestamptz), `ip_hash`
   (SHA-256 of IP + server secret, never the raw IP), `note`) and `withdrawal_declaration_item`
   (`declaration_id`, `order_item_id`).
2. Items **not shipped**: cancel and refund through the existing item cancellation path
   (`OrderItemCancellationService.cancelItems`, reason `CUSTOMER_REQUEST`). It takes an admin
   `User` today; add a system-actor variant rather than faking an admin, and record "withdrawal"
   as the source in the note.
3. Items **shipped or delivered**: create the return through the existing return path with status
   `REQUESTED`, reason `WITHDRAWAL` (new `ReturnReason` value, no mandatory free-text reason). One
   return per brand as today.
4. After commit (event listeners like the existing ones):
   - Customer: receipt email "Eingangsbestätigung deines Widerrufs" with order number, items, and
     `received_at` in Europe/Berlin. This is the legally required receipt on a durable medium.
   - Brand: per brand, an email. If any of its items were not shipped yet, subject starts with
     "Nicht versenden: Widerruf zu Bestellung …".
   - Admin: notice.

`WithdrawalReceiptDto`: `declarationId`, `receivedAt`, `orderNumber`, `cancelledItemIds[]`,
`returnNumbers[]`.

Logged-in customers use the same public endpoints (the frontend pre-fills); no separate route.

Admin: `GET /admin/withdrawals?page=&size=50` list (newest first) for the dashboard.

Tests (one per behaviour): unknown order and wrong email give identical 404; deadline passed → 409;
not-shipped item → cancelled and refunded; delivered item → return `REQUESTED`; receipt email
contains `received_at`; second withdrawal of the same item → 409 `ALREADY_WITHDRAWN`; rate limit.

## 4. ISS-0025 / ISS-0026 Product safety and warranty

### 4.1 Fields (one migration)

`brand_partner`: `manufacturer_name`, `manufacturer_address`, `manufacturer_email`,
`eu_responsible_name`, `eu_responsible_address`, `eu_responsible_email` (all nullable text).

`product`: the same six (nullable, override the brand) plus `safety_information` (text) and
`producer_guarantee_years` (smallint, nullable, 1–30).

### 4.2 Resolution and DTO

`ProductResponseDto.productSafety`:

```json
{
  "manufacturerName": "…", "manufacturerAddress": "…", "manufacturerEmail": "…",
  "euResponsibleName": null, "euResponsibleAddress": null, "euResponsibleEmail": null,
  "safetyInformation": null, "complete": true
}
```
Each field: product value if set, else brand value. `complete`: manufacturer name, address, email
present, and the EU person complete when the brand's `country` is outside the EU.
`ProductResponseDto.producerGuaranteeYears` (number \| null). Product identification = variant SKU,
already in the DTO.

Include `productSafety` on the single-product path. On list paths it may be omitted (see 0034 item 3,
same pattern as the size chart).

### 4.3 Write paths

- `UpdateBrandPartnerDto` (brand, `PATCH /brandpartner/me`) and admin brand update: the six brand fields.
- `CreateProductDto` / `UpdateProductDto` / admin `PATCH /admin/products/{id}`: the product fields.
- Validation: emails `@Email`, text max 500, `safetyInformation` max 4000.

### 4.4 Approval gate

`POST /admin/products/{id}/approve`: if `productSafety.complete == false` → 409
`"Produktsicherheitsangaben unvollständig"` with the missing field names.

Existing approved products: `GET /admin/products/safety-incomplete` (approved, `complete == false`,
with brand). `POST /admin/brands/{brandId}/safety-reminder` sends the brand one email listing its
incomplete products with a deadline 14 days from today, and stores `safety_reminder_sent_at` on the
brand. Hiding stays manual (existing hide endpoint).

### 4.5 Warranty notice in the order confirmation email

Add the harmonised notice text (Implementing Regulation (EU) 2025/1960, official German template; the
owner/frontend supplies the asset and text, do not invent it) to the customer order confirmation
email. Leave a clearly marked placeholder until the asset is supplied, and list it in your report.

## 5. ISS-0021 Free-shipping threshold per brand

- Migration: `brand_shipping_profile.free_shipping_threshold numeric(10,2) null`.
- `SetShippingProfileDto` (admin, `PATCH /admin/brands/{brandId}/shipping-profile`):
  `freeShippingThreshold` `@DecimalMin("0.01")`, nullable (null removes it).
- `FlatRateShippingCostService.calculate(brand, destination, brandItems)`: brand subtotal = sum of
  the items' charged line totals (after line discounts, before shipping). If a threshold is set and
  subtotal >= threshold → cost 0, new `ShippingCalculationMethod.BRAND_FREE_SHIPPING_THRESHOLD`.
  Otherwise the existing logic. Bump `RULE_VERSION`. The order's shipping snapshot stores it as today.
- Returns: never recompute shipping when a return drops the subtotal below the threshold (owner decision).
  Add a test that proves the refund does not deduct shipping.
- Public brand payload (`GET /brands/**`, the DTO the storefront uses):
  `shipping: { "cost": 5.00, "freeShippingThreshold": 100.00 }` (cost = brand flat rate or global
  default; threshold null when none).
- `POST /orders/preview` stays the confirmed figure.

Tests: below threshold → flat rate; equal → free; above → free; discount pushes below → flat rate;
no profile → global default unchanged.

## 6. ISS-0023 / ISS-0024 Tax preparation

### 6.1 Seller identity fields (one migration, all nullable)

`brand_partner`: `seller_type` (`INDIVIDUAL` \| `ENTITY`), `date_of_birth` (date),
`tax_identification_number`, `business_registration_number`, `vat_id_verified_at` (timestamptz),
`vat_id_verification_result` (text, the raw answer kept as proof).

Exists already: `legal_name`, address, `country`, `vat_id`, `tax_number`; IBAN and account holder in
the payout profile.

Property `app.tax.seller-identity-required` (default `false`). When `true`, brand onboarding and
`PATCH /brandpartner/me` require: `seller_type`, legal name, address, `tax_identification_number`
(or `tax_number`), and `date_of_birth` for individuals, `business_registration_number` for entities.
Keep `app.vat.vat-id-required: false`.

### 6.2 VAT ID check (eVatR)

`VatIdVerificationService` calling the BZSt eVatR interface for a **qualified** confirmation
(company name, city, postal code, street of the brand against its `vat_id`). Needs Enunas's own
USt-IdNr. as config `app.tax.own-vat-id` (env var; ask the owner, do not hard-code). Look up the
current eVatR API (it changed in 2025; use the officially documented REST interface) and note the
version used in the code comment.

- Trigger: brand approval, change of `vat_id`, and `POST /admin/brands/{brandId}/verify-vat-id`.
- Store `vat_id_verified_at` and the raw answer. Never block approval on it yet (adviser pending);
  expose the result in the admin brand DTO.
- Network failure: store nothing, return 502 to the admin call, log.

### 6.3 PStTG report export

`GET /admin/tax/pstg-report?year=2026` → JSON, and `?format=csv` for download. One row per brand
with any paid order in the year:

identity (`brandId`, `legalName`, `sellerType`, address, `country`, `taxIdentificationNumber`,
`taxNumber`, `vatId`, `businessRegistrationNumber`, `dateOfBirth`), `iban`, `bankAccountHolder`,
then per quarter Q1–Q4: `consideration` (paid amounts to the brand's items, minus refunds in that
quarter), `numberOfSales` (count of paid order lines or orders, see below), `feesWithheld`
(commission + any fees Enunas kept), then year totals and `exempt` (`numberOfSales < 30` **and**
`consideration < 2000.00`), and `missingFields[]`.

Source the money from the ledger (`ledger/`) so it matches payouts; reuse the § 22f export's queries
where they fit (`compliance/Vat22fExportService`). "Number of sales": count each paid order per brand
as one relevant activity; note this assumption in the code and in your report, the tax adviser
confirms it. The official XML format and BZSt upload are out of scope.

## 7. ISS-0031 / ISS-0032 Upsell

- `UpsellOfferRepository`: new query `findOfferedProductIds(buyerId)` from `upsell_offer` (any status).
  `pickListing` excludes bought **and** offered product ids. Test: expired offer for product X, new
  paid order → offer is not X; nothing left → no offer (existing empty path).
- `UpsellOfferResponseDto.offeredAt` (Instant, same microsecond truncation as `expiresAt`).
  Test: `expiresAt - offeredAt == window-minutes`.

## 8. ISS-0033 Image resize after upload

Uploads are presigned PUTs; the backend first sees the bytes at `verifyUploaded`.

- After a successful `verifyUploaded` for `PRODUCT_IMAGE`, `BRAND_HERO`, `ARTICLE_COVER`, `ARTICLE_IMAGE`,
  `BRAND_LOGO` (not videos or `VIDEO_THUMB`), publish an event; an `@Async` listener
  **after commit**:
  1. copies the object to `originals/<key>` (private, never resolved by `MediaUrlResolver`),
  2. reads it (JPEG, PNG, WebP input), strips all metadata, scales the long edge to max 2560 px
     (never upscales), writes JPEG quality 0.85, or PNG when the source has transparency,
  3. overwrites the served key with the result (same key, so no URL or DB change),
  4. on any failure leaves the served original as is and logs at WARN with the key.
- Image library: your choice; it must read WebP (ImageIO does not out of the box, e.g. TwelveMonkeys
  `imageio-webp` for reading). No native binaries in the Docker image if avoidable.
- Bucket: `originals/` must not be public and should not get the abandoned-upload lifecycle tag.
- One-off backfill: `POST /admin/media/reprocess` (ADMIN) runs the job for every existing image key
  without an `originals/` copy, in batches, returns counts.
- Tests: large JPEG → <= 2560 px and no EXIF; PNG with alpha stays PNG; small image not upscaled;
  failure leaves the original.

## 9. ISS-0011 / ISS-0034

- `system-documentation/`: add articles, business dashboard, size charts, upsell, per-brand returns,
  and everything from this handoff.
- 0034 item 1: move `ReturnRefundService.verifyAtProvider` into a `RefundVerifier` beside
  `PaymentProvider`. Item 7 is covered by §3 living in its own package. Other items only when touched.

## Report back

When done, report per section: what shipped, the migration numbers, any field or endpoint name
that differs from this file, the placeholder in §4.5, the "number of sales" assumption in §6.3,
and which owner tasks (§2) are still open. Update the vault issues only if the owner asks.
