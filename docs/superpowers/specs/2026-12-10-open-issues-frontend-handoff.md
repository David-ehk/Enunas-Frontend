# Frontend handoff: open issues from the company brain

Date: 2026-12-10 · Design: `2026-12-10-open-issues-design.md` (next to this file) · Backend handoff
(what the backend was asked): `2026-12-10-open-issues-backend-handoff.md` · Backend repo:
`C:\Users\david\OneDrive\Desktop\EnunasBackend`

Status: the backend part is built, tested (full suite 1216 tests green) and **uncommitted** in the
backend working tree. Nothing is deployed. Every contract below was read from the backend code, not
from the plan. Where the code differs from the plan, the item says **Differs from the plan**.

Conventions: base URL and auth as in `CLAUDE.md` (`lib/api/fetcher.ts`, `NEXT_PUBLIC_API_URL`).
Every error body is `{ timestamp, status, error, message, path }`, plus `code` where the backend
sets one. `FetchError` keeps `message` (German, mapped), `serverMessage`, `code`, `path` and **drops
every other body field**; §2 needs a small change for that.

## 0. Every new field is additive

All new request fields are optional unless a section says otherwise, and all new response fields can
be ignored by the current frontend. The only breaking change is §1 (reset-password now needs `email`),
and that one ships frontend-first. A `null` product or brand field means "not set"; nothing is ever
omitted from a response (fields are `null`, not absent), with the one exception of `code` in error
bodies.

## Ship order

| # | Item | Issue | Frontend ships | Depends on |
|---|---|---|---|---|
| 1 | Reset password sends `email` | 0029 | **First**, before the backend deploy | nothing |
| 2 | Upsell progress bar uses `offeredAt` | 0032 | any time (has its own fallback) | nothing |
| 3 | Withdrawal flow + footer link + admin list | 0013 | after backend deploy | lawyer wording (placeholders until then) |
| 4 | Product safety block, vendor/admin forms, admin lists | 0025 | after backend deploy | nothing |
| 5 | Warranty notice and label | 0026 | after backend deploy | **owner supplies the official asset** |
| 6 | Free-shipping progress in cart | 0021 | after backend deploy | admin sets thresholds |
| 7 | Seller identity fields, VAT check, PStTG download | 0023, 0024 | after backend deploy | tax adviser (required-flag stays off) |
| 8 | Images | 0033 | nothing to build | – |

Backend deploys after step 1 is live. Steps 2 to 7 can ship in any order once the backend is
deployed, except that each item only shows data after its backend is live. The new fields do not
exist on the old backend, so every new UI must tolerate `undefined` (this is how §6 falls back).

---

## 1. ISS-0029 Reset password

Backend now: `POST /auth/reset-password` (public).

```json
{ "email": "kundin@example.de", "token": "123456", "newPassword": "min 8 chars" }
```

| Case | Response |
|---|---|
| ok | 200, empty body |
| wrong, expired, burned, or no code for this email | 400 `"Invalid or expired reset code"` (one text for all) |
| `email` missing or not an email / `token` blank | 400 `"email: must not be blank"` / `"email: must be a well-formed email address"` / `"token: must not be blank"` |
| `newPassword` under 8 chars | 400 `"newPassword: New password must be at least 8 characters"` |
| too many requests | 429, `Retry-After` header (rule `password-change`: 10 per 15 min per IP) |

Five wrong codes burn the code (it is deleted); the user must request a new one with
`POST /auth/forgot-password` (unchanged; always 200, also for unknown emails; 3 per 15 min per IP).
Behavioural change: a code now works only together with the email it was sent to.

Frontend:
- `lib/api/modules/authApi.ts` `resetPassword`: send `{ email, token, newPassword }`.
- `app/(root)/passwort-vergessen/page.tsx`: keep the email from step 1 in state and send it in
  step 2. If step 2 is reached without it (reload), show an email field.
- Show one German message for a 400 with the text above: "Der Code ist ungültig oder abgelaufen.
  Fordere einen neuen an." plus a button back to step 1. A 429 gets the generic "zu viele Versuche".
- Ship first. The old backend ignores the extra `email`, so this is safe on its own.

---

## 2. ISS-0013 Withdrawal ("Vertrag widerrufen")

All wording below is a **placeholder** until the lawyer reviews it: labels, receipt text, footer
position. Keep the strings in one constants file so they change in one place.

### 2.1 Lookup: `POST /public/withdrawals/lookup` (no auth)

```json
{ "orderNumber": "ENS-…", "email": "kundin@example.de" }
```

200:

```json
{
  "orderNumber": "ENS-…",
  "items": [
    { "itemId": 41, "productName": "…", "brandName": "…", "size": "M", "color": "Schwarz",
      "quantity": 1, "status": "NOT_SHIPPED", "deadline": null,
      "withdrawable": true, "reasonNotWithdrawable": null }
  ]
}
```

- `status`: `NOT_SHIPPED` | `SHIPPED` | `DELIVERED`. `deadline` is a date string (`2026-12-31`, Berlin
  day) once the order is delivered, else `null`. `withdrawable` is the flag to use;
  `reasonNotWithdrawable` is `null` or one of `CANCELLED`, `ALREADY_WITHDRAWN`, `ALREADY_RETURNED`,
  `DEADLINE_PASSED`.
- **Differs from the plan:** there is no `orderedAt` in the response.
- Email is matched case-insensitively against the order's buyer email. Order number is trimmed.

| Case | Response |
|---|---|
| unknown order **or** wrong email (identical) | 404 `"Bestellung nicht gefunden."` |
| order not paid yet | 409 `"Diese Bestellung ist noch nicht bezahlt."` (no `code`) |
| blank `orderNumber`, blank or malformed `email` | 400 `"orderNumber: must not be blank"` etc. |
| rate limit: 10 per 15 min per IP | 429, `"Too many requests, please try again later."`, `Retry-After` |

### 2.2 Submit: `POST /public/withdrawals` (no auth)

```json
{ "orderNumber": "ENS-…", "email": "kundin@example.de", "itemIds": [41, 42], "note": "optional, max 1000, no HTML" }
```

201:

```json
{ "declarationId": 7, "receivedAt": "2026-12-10T14:03:22.123456Z", "orderNumber": "ENS-…",
  "returnNumbers": ["RET-…"] }
```

| Case | Response |
|---|---|
| lookup failures (unknown order, wrong email, unpaid) | same 404 / 409 as lookup |
| `itemIds` empty, or `note` over 1000 chars | 400 (`"itemIds: must not be empty"`, `"note: size must be between 0 and 1000"`) |
| an item id is not on this order | 400 `"Ein gewählter Artikel gehört nicht zu dieser Bestellung."` |
| any selected item not withdrawable | 409, body below |
| two submits race for the same item | 409, same body, every item `ALREADY_WITHDRAWN` |
| rate limit: 5 per hour per IP | 429, `Retry-After` |

The 409 body has extra fields beyond the usual envelope:

```json
{ "timestamp": "…", "status": 409, "error": "Conflict",
  "code": "DEADLINE_PASSED",
  "message": "Mindestens ein Artikel kann nicht widerrufen werden.",
  "path": "/public/withdrawals",
  "items": [ { "itemId": 41, "reasonNotWithdrawable": "DEADLINE_PASSED" } ] }
```

`code` is the reason of the first blocked item; use `items[]` for the per-item reasons. **`FetchError`
drops `items`**, so either add an optional `body` field to `FetchError` in `lib/api/fetcher.ts` (keep
the parsed JSON) or call this endpoint with a raw `fetch`. Prefer the first; it is a one-line change
and nothing else reads it. This is the only place the new field is needed.

What `receivedAt` and the id lists mean:
- `receivedAt` is a UTC instant. **Show it in Europe/Berlin** (`Intl.DateTimeFormat('de-DE',
  { timeZone: 'Europe/Berlin', dateStyle: 'long', timeStyle: 'medium' })`). It is the legal receipt
  time and equals the time in the receipt email.
- **Nothing is refunded at submit** (changed 2026-12-10; there is no `cancelledItemIds` any more).
  A brand may have shipped without entering it yet, so the admin refunds not-shipped items with one
  click after checking with the brand (see 2.3). Never promise "refunded" on the receipt screen.
- `returnNumbers`: returns opened (status `REQUESTED`) for items that were already delivered. Show
  them with the return instructions.
- Every other selected item (not shipped, or on the way) is recorded in the declaration only. Show
  those as one group: "Dein Widerruf ist erfasst. Wir melden uns zur Erstattung bzw. Rücksendung."
  (placeholder wording). The response does not echo the submitted ids; keep them from step 1, and use
  the lookup's `status` per item to word it.
- The backend also sends the receipt email to the customer, a notice to each brand (subject starts
  "Nicht versenden: Widerruf zu Bestellung …" if any of its items had not shipped) and a notice to
  the admin. Nothing to build for these.

### 2.3 Admin list: `GET /admin/withdrawals?page=&size=50` (ADMIN)

Spring `Page` of, newest first:

```json
{ "declarationId": 7, "orderNumber": "ENS-…", "email": "…", "receivedAt": "…Z",
  "items": [ /* same item objects as the lookup in 2.1, only the withdrawn ones */ ],
  "refundOpen": true, "note": null }
```

- Per item show name, brand, size/colour and `status`. `reasonNotWithdrawable: "CANCELLED"` means
  already refunded; otherwise it is `ALREADY_WITHDRAWN`.
- `refundOpen: true` means at least one item is withdrawn, not shipped and not yet refunded. Highlight
  those rows. They are the admin's to-do list.

**Refund button: `POST /admin/withdrawals/{declarationId}/refund` (ADMIN, no body).** Show it only when
`refundOpen`. Before calling, show a confirm dialog: "Hat der Brand bestätigt, dass nichts versendet
wurde?". The endpoint refunds every open item through Mollie (one refund per brand) and corrects the
ledger; there is no Mollie dashboard step.

| Case | Response |
|---|---|
| refunded | 200, the updated summary object (`refundOpen: false`) |
| nothing open (already refunded, or the brand has entered a shipment meanwhile) | 409 `"Nichts zu erstatten: …"` |
| Mollie refuses / outcome unknown | the same errors as the admin cancel-items call. Show `message`. Brands already refunded stay refunded; clicking again does the rest. |
| unknown id | 404 |

Put it as a tab or table next to Returns in the admin dashboard
(`app/(dashboard)/dashboard/admin/_components/Returns.tsx` is the neighbour; add a
`Withdrawals.tsx` and an `adminApi` call). Display `receivedAt` in Berlin time.

### 2.4 Where it goes in the frontend

- New route `app/(root)/widerruf/page.tsx`: step 1 form (order number, email, optional note),
  lookup, per-item checkboxes (all withdrawable items checked by default; non-withdrawable items shown
  disabled with a German reason per `reasonNotWithdrawable`, and the `deadline` date for
  `DEADLINE_PASSED`), step 2 summary with the button "Widerruf bestätigen", step 3 receipt screen
  ("Dein Widerruf ist eingegangen", date and time in Berlin, the three groups above). No login.
- Footer: own highlighted line "Vertrag widerrufen" above the legal links, on every page
  (`app/Homepage/components/footer`).
- Logged-in customers: no separate route. In `app/(root)/account/components/Bestellungen.tsx` (and
  the order view) add a "Vertrag widerrufen" entry that opens `/widerruf?order=ENS-…` with the order
  number pre-filled and the email taken from `GET /customer/me` / `GET /users/me`. The user still has
  to press the confirm button; the endpoints are the same public ones. The existing return request
  stays for return logistics.
- Per-item status texts (placeholders): `NOT_SHIPPED` "noch nicht versendet, wir erstatten nach
  Prüfung", `SHIPPED` "unterwegs", `DELIVERED` "zugestellt, Rücksendung folgt".
- Error mapping: 404 "Wir finden keine Bestellung zu diesen Angaben." (one text, never say which
  field was wrong); 409 unpaid "Die Bestellung ist noch nicht bezahlt."; 409 with `items` as per-item
  reasons; 429 "Zu viele Versuche, bitte später erneut" (read `Retry-After`).

---

## 3. ISS-0025 / ISS-0026 Product safety and warranty

### 3.1 Public product response

`productSafety` and `producerGuaranteeYears` are on **detail responses only**
(`GET /products/{id}`, `/products/sku/{sku}` and the other single-product reads, plus the responses
of the create/update endpoints). On list and search responses `productSafety` is `null`.

```json
"productSafety": {
  "manufacturerName": "…", "manufacturerAddress": "…", "manufacturerEmail": "…",
  "euResponsibleName": null, "euResponsibleAddress": null, "euResponsibleEmail": null,
  "safetyInformation": null,
  "complete": true
},
"producerGuaranteeYears": 5
```

Each value is the product's own value if set, else the brand's default, else `null`.
`complete` is `false` when manufacturer name, address or email is missing, or when the brand is
established outside the EU and the EU responsible person is not complete. **`missingFields` is not
in the public response** (differs from the plan, dropped on purpose). The product identifier is the
variant `sku` already in `variants[]`.
`producerGuaranteeYears` is `null` or an integer 1 to 30.

Frontend (product page, `app/(root)/bekleidung/[brand]/[slug]/`):
- Collapsible row "Produktsicherheit" next to `SizeGuideRow.tsx`: manufacturer block, EU
  responsible block (only if any field set), `safetyInformation`, and the SKU of the selected variant.
  Show a field only when not `null`. Hide the whole row when `productSafety` is `null`.
  Do not show "unvollständig" to customers.
- Add `productSafety` / `producerGuaranteeYears` to the product type and `productResponseAdapter.ts`.
- Warranty notice (ISS-0026), by law from 27.09.2026: the harmonised notice next to the gallery
  (`ImageGallery.tsx` / `ProductDetails.tsx`) and in `CartSidebar` / `CartSummary`; when
  `producerGuaranteeYears` is set, the harmonised label with the years next to it. **The asset is
  not supplied yet.** Build the slot with an obvious placeholder component; do not draw or reword
  the EU graphic. The backend order-confirmation email carries a marked TODO for the same notice.

### 3.2 Write paths (vendor and admin forms)

The six contact fields are **flat** in every request and response (no nested object):
`manufacturerName`, `manufacturerAddress`, `manufacturerEmail`, `euResponsibleName`,
`euResponsibleAddress`, `euResponsibleEmail`.

| Where | Endpoint | Fields |
|---|---|---|
| brand defaults (vendor) | `PATCH /brandpartner/me` | six fields |
| brand defaults (admin) | `PATCH /admin/brands/{brandId}` | six fields, next to legal name/address/tax ids |
| product create | `POST /products/create` | six fields + `safetyInformation` + `producerGuaranteeYears` |
| product update (vendor) | `PUT /products/update/{id}` | same |
| product update (admin) | `PATCH /admin/products/{productId}` | same |
| brand application | `POST /brandpartner/apply` | **not accepted**; brands set defaults after registering |

Limits: each of the six at most 500 characters, no HTML; the two emails must be valid emails;
`safetyInformation` at most 4000 characters, no HTML; `producerGuaranteeYears` integer 1 to 30.
Validation errors read `"operators.manufacturerEmail: must be a well-formed email address"`
(note the `operators.` prefix on the six fields; `safetyInformation` and `producerGuaranteeYears`
have none). Show them by matching the part after the dot.

Update semantics (important for the forms):
- `null` or an omitted field means **keep the current value**.
- To **clear** a text field send an empty string `""` (blank counts as not set; an empty email
  passes validation).
- `producerGuaranteeYears` **cannot be cleared** once set; sending `null` keeps it. Tell the owner if
  vendors need a "no guarantee" option: it needs a backend change.
- The vendor product edit response (`ProductResponseDto`) only carries the **resolved** block, not
  the raw override. The edit panel can therefore not tell an override from an inherited brand value.
  Pre-fill the product override fields empty, label them "leer = Standard der Marke" and show the
  resolved value as a hint. For the brand defaults, `GET /brandpartner/me` returns the six fields
  (flat, `null` when unset) so that form can pre-fill.
- Place: `vendor/_components/Settings.tsx` (brand defaults), `vendor/_components/products/EditPanel.tsx`
  and `CreateWizard.tsx` (overrides, collapsed by default), admin brand edit in
  `admin/_components/Brands.tsx`, admin product edit in `admin/_components/Products.tsx`.
  Show the "EU-Verantwortlicher" group when the brand's `addressCountry` is outside the EU.

### 3.3 Admin: approval gate and the incomplete list

- `POST /admin/products/{productId}/approve`: if the resolved data is incomplete,
  **409** `"Produktsicherheitsangaben unvollständig: manufacturerName, manufacturerAddress"` (field
  names, comma separated, after the colon). Show the German label for each name and keep the product
  in its current state. The reject and hide endpoints are unchanged.
- **Differs from the plan / know this:** a vendor-created product is created `ACTIVE` immediately and
  the gate only runs on this admin approve call. Whether product create should also be gated is an
  open decision on the owner side (see the last section). Do not rely on create being blocked.
- `GET /admin/products/safety-incomplete` (ADMIN) returns a plain array (no page) of active products
  with incomplete data:

```json
[ { "productId": 12, "productName": "…", "brandId": 3, "brandName": "…",
    "missingFields": ["manufacturerEmail"], "safetyReminderSentAt": null } ]
```

  `safetyReminderSentAt` is an ISO instant of the last reminder to that brand, or `null`.
  Add a "Produktsicherheit unvollständig" table to the admin dashboard, grouped by brand.
- `POST /admin/brands/{brandId}/safety-reminder` (ADMIN): 204, no body. Emails the brand once,
  listing its incomplete products with a deadline 14 days from today (Berlin date) and stores the
  time. 409 `"Marke hat keine Produkte mit unvollständigen Sicherheitsangaben"` when that brand has
  none; 404 for an unknown brand. Button per brand, then refresh the list. Hiding after the deadline
  stays manual (existing hide button).

---

## 4. ISS-0021 Free shipping per brand

### 4.1 Public brand profile

`GET /brands/{id}/public-profile` and `GET /brands/slug/{slug}/public-profile` (both public) now have:

```json
"shipping": { "cost": 5.00, "freeShippingThreshold": 100.00 }
```

`cost` is the brand's flat rate, or the platform default (5.00) when the brand has none.
`freeShippingThreshold` is `null` when the brand has no threshold. **Differs from the plan/brief:**
the block is on these two `public-profile` endpoints, not on `GET /brands/{slug}`. `publicBrandApi.ts`
(`PublicBrand`) must read it; it is `undefined` on the old backend, so fall back to 5 EUR and no
threshold, as `lib/pricing.ts` does today.

### 4.2 What the cart must do

- Per brand group in `CartSidebar` / `CartSummary`: line "Versand {brand}: 5,00 €" or "kostenlos",
  and when a threshold exists and is not reached "Noch {threshold - subtotal} € bis zum kostenlosen
  Versand bei {brand}". Reached means brand subtotal **>=** threshold (equal is free).
- Brand subtotal = sum of that brand's line totals **after line discounts, before shipping**. Use
  the same price the cart already shows per line.
- `lib/pricing.ts` `estimateShipping` takes per-brand rate and threshold. It stays an estimate;
  checkout shows the number from `POST /orders/preview`, which the backend computes with the
  threshold. The `shippingBreakdown` lines there carry the method; free-by-threshold reports the
  new method `BRAND_FREE_SHIPPING_THRESHOLD` (a brand rate of 0 with the threshold met also reports
  it). Treat an unknown method as generic.
- A return never adds shipping afterwards if the brand falls below the threshold. State this in the
  FAQ/returns text; there is nothing to compute in the UI.
- Account hint in the cart CTA, as in the design doc: unchanged by the backend.

### 4.3 Admin shipping profile

`PATCH /admin/brands/{brandId}/shipping-profile`:

```json
{ "shippingCost": 5.00, "freeShippingThreshold": 100.00, "originCountry": "DE", "avgShippingDays": 3 }
```

**Full replace: every field is written on every call; an omitted field is cleared.** Omitting
`freeShippingThreshold` removes the threshold (and omitting `shippingCost` drops the brand to the
platform rate). The admin form must load the current values and always send all four. Limits:
`shippingCost >= 0` (0 = free shipping for that brand), `freeShippingThreshold >= 0.01` (use `null`
for none, never 0), `originCountry` exactly two letters. 400 text e.g.
`"freeShippingThreshold: must be positive"`. Response: `BrandPartnerResponseDto`. The threshold is
set by the admin only (decision Q4); no vendor UI.
Place: the existing shipping-profile form in `admin/_components/Brands.tsx`; add one field.

---

## 5. ISS-0023 / ISS-0024 Tax preparation

### 5.1 Seller identity fields (vendor onboarding and profile)

Accepted on `POST /brandpartner/apply` (onboarding) and `PATCH /brandpartner/me` (profile), returned
on `GET /brandpartner/me` and the admin brand list (`BrandPartnerResponseDto`):

| Field | Type | Limit / note |
|---|---|---|
| `sellerType` | `"INDIVIDUAL"` \| `"ENTITY"` | anything else is 400 `"Invalid value 'X' for 'sellerType'. Allowed values: [INDIVIDUAL, ENTITY]"` |
| `dateOfBirth` | date `YYYY-MM-DD` | individuals only |
| `taxIdentificationNumber` | string | max 64 (Steuer-IdNr. or foreign TIN) |
| `businessRegistrationNumber` | string | max 64 (Handelsregister), entities only |

Existing fields that count toward the same requirement: `legalName`, `addressStreet`,
`addressPostalCode`, `addressCity`, `addressCountry`, `taxNumber`, `vatId`. On `PATCH /brandpartner/me`
a `null` or omitted field keeps the current value.

Behaviour is switched by the backend property `app.tax.seller-identity-required`, **default
`false`**: today every identity field is optional. When the owner switches it on, `POST
/brandpartner/apply` and `PATCH /brandpartner/me` answer **400**
`"Seller identity incomplete, missing: sellerType, taxIdentificationNumber, dateOfBirth"`
(comma-separated field names after `missing: `). The rule: `sellerType`, `legalName`, the four address
fields, tax id (either `taxIdentificationNumber` or `taxNumber`), `dateOfBirth` for `INDIVIDUAL`,
`businessRegistrationNumber` for `ENTITY`. The frontend does not know the flag, so:
- Build the fields as optional with a banner "Für die steuerliche Meldung benötigt" (decision Q10).
- On a 400 whose `serverMessage` starts with `"Seller identity incomplete, missing: "`, parse the
  names after the colon, mark exactly those fields and show the banner as an error.
- Making them required in the UI later is a one-line switch, done together with the backend flag.
- The admin master-data endpoint (`PATCH /admin/brands/{brandId}`) does **not** accept the identity
  fields (read-only for admin). Admin can see them but not fix them for a brand.

Place: `app/(dashboard)/dashboard/register/page.tsx` (onboarding), `vendor/_components/Settings.tsx`
(profile), `lib/api/modules/brandApi.ts`, `lib/brandSettingsValidation.ts`.

### 5.2 VAT ID verification (admin)

`BrandPartnerResponseDto` (admin brand list and every brand response) now has `vatIdVerifiedAt`
(ISO instant or `null`) and `vatIdVerificationResult` (the raw BZSt answer as a **JSON string** or
`null`; show it in a collapsible "Rohantwort", do not parse it for logic). The backend runs the
check itself on brand approval and when a brand changes its `vatId`; it never blocks approval.

`POST /admin/brands/{brandId}/verify-vat-id` (ADMIN, no body) re-runs it and returns the updated
`BrandPartnerResponseDto`.

| Case | Response |
|---|---|
| checked | 200, `vatIdVerifiedAt` and `vatIdVerificationResult` updated |
| brand has no `vatId`, or Enunas's own VAT ID is not configured | 200, **nothing changed** (silently skipped). If `vatIdVerifiedAt` is unchanged after the call, tell the admin "Keine Prüfung möglich: USt-IdNr. fehlt oder nicht konfiguriert" |
| BZSt unreachable or no business answer | **502** `"VAT-ID verification service is not available right now"`, nothing stored |
| unknown brand | 404 |

Button "USt-IdNr. prüfen" with spinner (the call can take up to 15 seconds) on the brand detail in
`admin/_components/Brands.tsx`, plus the verified date and result. A BZSt business answer that says
"invalid" or "no match" is still HTTP 200 with the answer stored; reading what the answer means is
for the admin.

### 5.3 PStTG report (admin)

`GET /admin/tax/pstg-report?year=2026` (ADMIN) returns a JSON array, one row per brand with any paid
order in that year. `?format=csv` returns a file download instead (`Content-Type: text/csv`,
`Content-Disposition: attachment; filename="pstg-report-2026.csv"`, UTF-8). `year` is required and
must be 2000 to 2100 (400 otherwise, message in the standard body). Quarters are Berlin quarters.

```json
{ "brandId": 3, "legalName": "…", "sellerType": "ENTITY",
  "addressStreet": "…", "addressPostalCode": "…", "addressCity": "…", "addressCountry": "DE",
  "country": "DE", "taxIdentificationNumber": null, "taxNumber": "…", "vatId": "DE…",
  "businessRegistrationNumber": null, "dateOfBirth": null,
  "iban": "…", "bankAccountHolder": "…",
  "q1": { "consideration": 120.00, "numberOfSales": 3, "feesWithheld": 21.60 },
  "q2": { … }, "q3": { … }, "q4": { … },
  "totalConsideration": 480.00, "totalSales": 12, "totalFees": 86.40,
  "exempt": true, "missingFields": ["sellerType", "taxIdentificationNumber"] }
```

`exempt` = fewer than 30 sales **and** less than 2000.00 consideration in the year. Amounts are JSON
numbers in EUR. `missingFields` lists identity fields (and `iban`) still missing for the report.
"Number of sales" counts each paid order of the brand as one; the tax adviser still has to confirm
that. The CSV has the same columns flattened (`q1Consideration`, `q1NumberOfSales`, `q1FeesWithheld`,
…), and `missingFields` joined with `;`.

Frontend: an admin page (e.g. under Settlements/Business) with a year select, a table of the rows
(brand, totals, exempt badge, missing-fields badge) and a "CSV herunterladen" button. Fetch the CSV
with the auth header and save the blob (a plain `<a href>` carries no token). Use a clear label:
"Entwurf für den Steuerberater, kein amtliches Meldeformat". The official XML and the BZSt upload are
out of scope.

---

## 6. ISS-0031 / ISS-0032 Upsell offer

`GET` and `POST /orders/{orderNumber}/upsell-offer` (existing) now include `offeredAt` (ISO instant,
UTC). It is set when the offer is eligible, with the same microsecond precision as `expiresAt`, and
`expiresAt - offeredAt` equals the configured window (10 minutes today).

```json
{ "eligible": true, "offerId": 9, "status": "OFFERED", "percent": 10,
  "offeredAt": "2026-12-10T14:00:00.000000Z", "expiresAt": "2026-12-10T14:10:00.000000Z",
  "serverNow": "…Z", "product": { … }, "listingId": 5, "listPrice": 59.00, "offerPrice": 53.10 }
```

Frontend `app/(root)/angebot/[brand]/[slug]/page.tsx` (and `lib/api/upsellOfferAdapter.ts`):
window = `expiresAt - offeredAt`; remove the `OFFER_WINDOW_MS` constant; if `offeredAt` is missing or
the result is not positive, fall back to 10 minutes. Keep using `serverNow` for clock skew.
Backend side (no UI): an offered product is never offered to the same customer again, so a customer
with nothing left to be offered simply gets `eligible: false`.

---

## 7. ISS-0033 Images

No frontend change. URLs and keys stay the same. After an image upload is confirmed, the backend
resizes it **asynchronously**: the long edge is limited to 2560 px, metadata is stripped, JPEG (or
PNG when transparent) replaces the file under the same URL. So right after an upload, for a moment
the URL still serves the original bytes, then the smaller file; a browser or `next/image` cache may
show either. Do not rely on file size or dimensions immediately after upload. Originals are kept
privately and are never served. An admin-only `POST /admin/media/reprocess` backfills old images
(returns `{ processed, skipped, failed }`); it is an owner/ops action, no UI needed.

---

## Open on the owner side

| Item | Blocks |
|---|---|
| Official harmonised warranty notice and label asset (Implementing Regulation (EU) 2025/1960, German template files) | §3.1 notice and label in product page, cart, and the order confirmation email (backend email has a marked TODO) |
| Lawyer review of withdrawal wording: labels, receipt text, footer placement, status texts | §2 final copy (all strings are placeholders until then) |
| Tax adviser: which seller identity fields are required, whether "number of sales" = paid orders is right, whether the report is needed at all | switching `app.tax.seller-identity-required` on, making §5.1 fields required in the UI, using §5.3 for filing (deadline 31.01.2027) |
| Enunas's own USt-IdNr. as env var `ENUNAS_VAT_ID` | §5.2 button does nothing useful until set (silently skipped) |
| Decide whether product create should also be blocked while safety data is incomplete (today only admin approve is) | §3.3 |
| Decide whether a vendor needs to clear `producerGuaranteeYears` | §3.2 |
| Set thresholds per brand (admin), on the brand's request | §4 only shows progress for brands that have one |
| Upsell is behind `UPSELL_ENABLED` (default `false`) | §6 does nothing visible until the flag is on |
