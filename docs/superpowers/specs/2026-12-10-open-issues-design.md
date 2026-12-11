# Open issues from the company brain: design

Date: 2026-12-10
Source: Obsidian vault `Business/Enunas AI Operating System/12_ISSUES/` (open list in `Issues.md`)
Repos: frontend `C:\dev\enunas` (this repo), backend `C:\Users\david\OneDrive\Desktop\EnunasBackend`
Backend handoff: `2026-12-10-open-issues-backend-handoff.md` (next to this file)

## 1. Intent

The vault lists 25 open issues. Around 20 of them touch code, and several are legal duties that apply
already (withdrawal button since 19.06.2026, warranty label since 27.09.2026, product safety
information since 13.12.2024, the platform tax report due 31.01.2027). The goal is one plan that
says, per issue, what gets built where, in what order, and what stays waiting for a decision by the
owner or an adviser, so that a frontend and a backend session can each work through their part
without going back to the owner.

Success: every legal duty that applies today is either built or has a named blocker; no security
issue is open; the tax adviser gets one short list of questions with the data already prepared.

## 2. Decisions already made by the owner (2026-12-09 / 2026-12-10)

| Issue | Decision |
|---|---|
| ISS-0008 payout hold 7 days vs 14-day return period | **Intended.** Payouts are made manually once a month by the owner. No code change. Close the issue. |
| ISS-0002 newsletter | **Postponed.** No work now. |
| ISS-0021 guest checkout | **No guest orders at launch.** |
| ISS-0021 shipping per brand | **A + C**: keep 5 EUR per brand but show it early and per brand (A); add a free-shipping threshold per brand, set by the admin (C). |
| ISS-0023 / ISS-0024 tax | **Prepare the code now** (data fields, export) and prepare questions for the tax adviser. The legal answer stays with the adviser. |
| ISS-0012 credentials in the public repo | **Done on 2026-12-09** except rotation (see §5.1). Test-account password stays for now; owner removes it later. |

Decided in the review round on 2026-12-10 (the owner accepted every recommendation):

| # | Issue | Decision |
|---|---|---|
| Q1 | 0013 | **Build the withdrawal function now**; a lawyer reviews the wording afterwards. |
| Q2 | 0013 | Link "Vertrag widerrufen" as its **own highlighted line in the footer** on every page. A header link only if the lawyer asks for it. |
| Q3 | 0013 | Withdrawal **before shipment cancels and refunds** the items through the existing cancellation path; the brand gets an email at once. |
| Q4 | 0021 | Free-shipping threshold is **set by the admin**, per brand, on the brand's request. No brand-side UI. |
| Q5 | 0021 | A return that drops a brand below its threshold **does not** charge shipping afterwards. Stated in the FAQ. |
| Q6 | 0025 | Missing safety information **blocks approval of new products**. Already approved products stay online; the admin gets a list and brands get **14 days** to complete it. |
| Q7 | 0027 | The two anonymous events `search` and `add_to_cart` are **approved**. |
| Q8 | 0031 | A product offered once to a customer is **never offered to that customer again**. |
| Q9 | 0033 | The **original stays private in S3**; a resized copy is what gets served. |
| Q10 | 0023/0024 | New tax fields are **optional with a banner** until the tax adviser confirms; then required. |
| Q11 | all | Build order as in §5. Tax adviser questions (§7) go out **this week** because of the 31.01.2027 deadline. |

## 3. Goals, non-goals, anti-goals

Goals
- Close the open security issues (0012, 0029) and make deploys safe (0017).
- Build the legally required customer-facing pieces whose requirements are clear in the law text
  (0013, 0025, 0026), with wording marked for a lawyer's review.
- Make shipping costs visible early and allow per-brand free shipping (0021).
- Prepare the seller data and the export the tax report needs (0023, 0024).
- Fix the small offer issues (0031, 0032) and the image weight (0033).

Non-goals
- Newsletter (0002), guest checkout, commission change to 20% (0010).
- Deciding whether Enunas is seller or intermediary (0014). That is for a lawyer; it changes the
  terms text, not this plan's code.
- Filing the tax report. The plan prepares data; registering at the BZSt and filing is the owner's.

Anti-goals (would make this a failure even if it works)
- A withdrawal flow that needs a login, or hides behind the account page.
- Any new public claim (sustainability, "fair", warranty promises) that is not provable.
- Breaking the password reset in production because backend and frontend deploy in the wrong order.
- Collecting personal data for analytics without a basis in the privacy policy.

## 4. Constraints

- Frontend: Next.js 16 App Router, Tailwind v4, design rules in `CLAUDE.md` (colours, fonts, motion).
  Product routes `/bekleidung/[brand]/[slug]`.
- Backend: Spring Boot 4.1.3 (uncommitted bump in the backend repo), Java 21, Flyway, `ddl-auto: validate`,
  last migration `V50__password_reset_attempts.sql`. Uploads are presigned PUTs straight to S3; the
  backend never sees image bytes during upload.
- Backend has uncommitted work in progress for 0029 and 0017 (see §5.1, §5.2). Do not redo it.
- Legal pages are German. Code comments and docs are English.
- Tests first, per `CLAUDE.md` (frontend) and the backend's own `CLAUDE.md`.

## 5. Design per issue

Order of the sections is the recommended build order.

### 5.1 ISS-0012 Credentials in the public repository: finish

Done: history of `main`, `foo`, `feat/payout-revenue-shipping-split` rewritten and force-pushed; DB
and admin passwords gone from every commit; local repo moved to the new history; commit `0307d5f`
stops tracking `.claude/settings.local.json` (not pushed yet, it would publish `c3c2efc` with it).

Left, owner only:
1. Change the password of `admin@enunas.com` on production, or delete that account.
2. Change the database password wherever it is used.
3. Optional: ask GitHub Support to purge cached views of the old commits.
4. Push `0307d5f` with the next push.
5. Later: remove the shared test-account password from `docs/superpowers/` (and history) once testing is over.

### 5.2 ISS-0029 Password reset code bound to the account

Backend (in progress, uncommitted): `ResetPasswordDto` gains `email`; the code is stored as a hash;
lookup is by email only; 5 wrong tries burn the code; same error text for every failure;
migration `V50` adds `password_reset_attempts`.

Frontend (new):
- `lib/api/modules/authApi.ts` `resetPassword` sends `{ email, token, newPassword }`.
- `app/(root)/passwort-vergessen/page.tsx`: keep the email from step 1 in state and send it in step 2.
  If the user lands on step 2 without it (reload), show the email field again.
- Error text: one message for wrong, expired or burned code ("Der Code ist ungültig oder abgelaufen.
  Fordere einen neuen an."), with a button back to step 1.

Deploy order (anti-goal above): **frontend first**. Spring's Jackson ignores unknown fields, so the
current backend accepts the extra `email`. Then deploy the backend. Reverse order breaks resets.

### 5.3 ISS-0017 Tests before deploy, backups, uptime

Backend (in progress, uncommitted): `deploy.yml` runs `./mvnw -B test` before the Docker build.
Left:
- Add `spring-boot-starter-actuator`, expose only `health` (no details) at `/actuator/health`,
  permit it in security config. Rate-limit rules must not block it.
- Owner: check that automated RDS backups are on, restore one into a scratch instance once, and note
  the date in the vault. Set up an external uptime check on `https://api.enunas.com/actuator/health`
  and on the shop homepage, alerting by email. The service is the owner's pick (free tiers suffice).

### 5.4 ISS-0016 Spring Boot support

Resolved by the uncommitted bump to 4.1.3 (supported to July 2027). Commit it with the 0017 work,
run the full suite (needs Docker for Testcontainers). Add a vault reminder to move to 4.2 before
July 2027. Close the issue after deploy.

### 5.5 ISS-0013 Electronic withdrawal function (§ 356a BGB)

Decided (Q1–Q3): build now, footer line, withdrawal before shipment cancels and refunds.

What the law text requires (read 2026-12-07): a function labelled "Vertrag widerrufen" or equally
clear wording, available during the withdrawal period, a confirmation step labelled "Widerruf
bestätigen" or equally clear, and a receipt on a durable medium (email) without delay.

Frontend
- A link "Vertrag widerrufen" in the footer on every page, visually prominent (not hidden among legal
  links: own line, purple, above the legal links). New route `app/(root)/widerruf/page.tsx`.
- Step 1 form, **no login**: order number, email used for the order, which items (all by default,
  per-item checkboxes when the order lookup succeeds), optional free text. No mandatory reason.
- Step 2: summary of what will be withdrawn and a button "Widerruf bestätigen".
- Step 3: confirmation screen "Dein Widerruf ist eingegangen" with date and time; email receipt sent.
- Logged-in customers: the account order view gets the same "Vertrag widerrufen" entry that opens
  the flow pre-filled. The existing return request stays for the return logistics.

Backend (public, rate-limited)
- `POST /public/withdrawals/lookup` `{ orderNumber, email }` → order items that are still withdrawable.
  Same 404-style answer for unknown order and wrong email (no order enumeration).
- `POST /public/withdrawals` `{ orderNumber, email, itemIds[], note? }` → creates a withdrawal record with a
  timestamp, sends the receipt email to the customer and a notice to the admin and the brand.
  If any of the items has not shipped yet, the brand email says so in its subject
  ("Nicht versenden: Widerruf zu Bestellung …").
- A withdrawal is a legal declaration, separate from a return: store it in its own table
  (`withdrawal_declaration`: order id, item ids, email, received_at, ip hash, note). It then opens
  the normal return flow (status `REQUESTED`) for those items so admin handling stays as today.
- Window: open from order (a consumer can withdraw before delivery too) until 14 days after
  delivery of the item; after that the lookup answers "Frist abgelaufen" with the deadline date.
  Before shipment, a withdrawal cancels the items through the existing item cancellation path.
- Rate limits: lookup 10 per 15 min per IP, submit 5 per hour per IP.

What stays for the lawyer: exact labels, receipt text, whether the per-page link may sit in the footer.

### 5.6 ISS-0021 Shipping cost early and per brand (A + C)

Frontend (A)
- `CartSidebar` and `CartSummary`: group items by brand; under each brand group one line
  "Versand {brand}: 5,00 €" or "Versand {brand}: kostenlos", plus once a short line
  "Jede Marke versendet selbst, daher Versand pro Marke." Total shipping in the summary as today.
- Show the remaining amount when a brand has a threshold: "Noch 23,00 € bis zum kostenlosen
  Versand bei {brand}".
- Checkout already shows the login hint before submit (line 329); keep it. Move the account hint
  also into the cart CTA ("Zur Kasse" with a line "Für die Bestellung ist ein Konto nötig") so it is
  known before the checkout page.
- `lib/pricing.ts` `estimateShipping` needs per-brand rates and thresholds. Source: a new public
  field on the brand payload (below). Fallback stays 5 EUR per brand. `POST /orders/preview` stays
  the confirmed figure.

Backend (C)
- `BrandShippingProfile` gains `freeShippingThreshold` (nullable `BigDecimal`). Migration.
- `FlatRateShippingCostService.calculate`: if threshold set and the brand subtotal of `brandItems`
  (after line discounts, before shipping) is >= threshold, cost 0 with a new method
  `BRAND_FREE_SHIPPING_THRESHOLD`. Bump `RULE_VERSION`.
- `SetShippingProfileDto` (admin) accepts the threshold, `@DecimalMin("0")`.
- Public brand response gets `shipping: { cost, freeShippingThreshold }` so the cart can estimate.
- Refunds: if a partial return drops a brand subtotal below the threshold, the shipping already
  given free is **not** charged afterwards (builder call, simplest and customer-friendly; state it in
  the FAQ).

### 5.7 ISS-0025 Product safety information (GPSR)

Required per offer (IHK, 2026-12-07): manufacturer name and postal plus electronic address; if the
manufacturer is outside the EU, the responsible person in the EU with the same details; product
identification (type, batch or serial number, or other identifier); warnings and safety information
in German where applicable.

Backend
- Brand level defaults (most brands manufacture themselves): `BrandPartner` gains
  `manufacturerName`, `manufacturerAddress`, `manufacturerEmail`, `euResponsibleName`,
  `euResponsibleAddress`, `euResponsibleEmail` (EU fields required when `country` is outside the EU).
- Product level overrides, all nullable: the same six fields plus `safetyInformation` (text).
- Product identification: the variant SKU already exists; expose it as the identifier.
- `ProductResponseDto` gets a resolved `productSafety` block (override, else brand default).
- Admin product approval: refuse approval while the resolved manufacturer name, address or email is
  missing (and the EU person for non-EU brands). Existing approved products stay online (Q6): an
  admin list "Produktsicherheit unvollständig" with the date the brand was asked, and one email per
  brand asking to complete the data within 14 days. Hiding after the deadline is a manual admin
  action (the existing hide endpoint), not automatic.
Frontend
- Product page: a collapsible row "Produktsicherheit" next to the size guide row, showing the
  resolved block and the SKU of the selected variant.
- Vendor dashboard: fields in brand settings (defaults) and in the product edit panel (overrides,
  collapsed by default).

### 5.8 ISS-0026 Warranty notice and label

The duty applies from 27.09.2026. Basis: Directive (EU) 2024/825 and **Implementing Regulation
(EU) 2025/1960**, which fixes the design of the harmonised **notice** (legal guarantee of
conformity, always required) and the harmonised **label** (commercial durability guarantee by the
producer, only when one is offered). Per IHK sources (searched 2026-12-10, regulation text and
annexes not read): online, the notice must appear **next to the product image and again in the
cart**; templates are published as PDF and HTML. WKO (Austria) also names the post-contract
information (confirmation email); treat that as required here too unless the lawyer says otherwise.
The graphics and wording are fixed by the EU; they must be taken from the official templates, not
redrawn.

- Frontend: the harmonised **notice** directly beside or below the gallery on every product page,
  and in `CartSidebar` / `CartSummary`. Official template asset, German version.
- Backend: product field `producerGuaranteeYears` (nullable). When set, the frontend shows the
  harmonised **label** with the years beside the notice. Vendors set it in the product edit panel.
  The order confirmation email includes the notice.
- Before building: the builder reads Annex I and II of Regulation (EU) 2025/1960 and takes the
  official template files. The builder must not invent the graphic.

### 5.9 ISS-0023 / ISS-0024 Tax preparation

Code prepares data; legal answers come from the tax adviser (questions in §7).

Backend
- `BrandPartner` gains: `sellerType` (INDIVIDUAL | ENTITY), `dateOfBirth` (individuals),
  `taxIdentificationNumber` (Steuer-IdNr. or foreign TIN), `businessRegistrationNumber`
  (Handelsregister, entities), `vatIdVerifiedAt`, `vatIdVerificationResult` (raw result kept as proof).
  `legalName`, address, `vatId`, `taxNumber`, IBAN and account holder (payout profile) exist already.
- VAT ID check: a service that calls the BZSt eVatR interface for a qualified confirmation (needs
  Enunas's own USt-IdNr.) and stores the answer with the timestamp. Run on brand approval and on
  change of the VAT ID; admin button "USt-IdNr. prüfen". Keep `vat-id-required: false` until the
  adviser answers.
- Platform report export (PStTG): admin endpoint
  `GET /admin/tax/pstg-report?year=2026` returning per brand: identity fields above, IBAN, account
  holder, per quarter the paid consideration, the number of sales, and the commissions and fees
  withheld; plus a flag `exempt` (fewer than 30 sales **and** less than 2,000 EUR in the year).
  Source: paid orders minus refunds from the ledger. CSV download in the admin dashboard. The
  official XML format and BZSt upload are out of scope until the adviser confirms the duty.
Frontend
- Vendor onboarding and settings: the new fields, optional with a banner "Für die steuerliche
  Meldung benötigt" (Q10). Making them required is a one-line switch once the adviser confirms:
  backend property `app.tax.seller-identity-required` (default `false`) that the validation reads.
- Admin: VAT check button and result on the brand detail; the report download.

### 5.10 ISS-0031 Offer does not come back

Backend: `findOfferableListings` also excludes products this customer was offered before (any status,
forever, Q8), from `upsell_offer` by buyer. If nothing is left, no offer (existing empty path). Test: an expired
offer for product X and a new paid order → the next offer is not X.

### 5.11 ISS-0032 Offer progress bar

Backend: `UpsellOfferResponseDto` gains `offeredAt` (Instant). Frontend
`app/(root)/angebot/[brand]/[slug]/page.tsx`: window = `expiresAt - offeredAt`; drop the
`OFFER_WINDOW_MS` constant; fall back to 10 min if `offeredAt` is missing (old backend).

### 5.12 ISS-0033 Image weight

Frontend part done (gallery uses `next/image`). Left:
- Backend: after `verifyUploaded` confirms an image upload, an async job downloads the original,
  copies it to a private key prefix `originals/<same key>` (never served, Q9), strips metadata (EXIF
  can hold GPS), scales the long edge to at most 2560 px, re-encodes as JPEG quality 85 (PNG with
  transparency stays PNG), and writes the result under the original served key, so no URL changes.
  Browsers still get WebP/AVIF from `next/image`; the job only cuts the served file's size and
  removes metadata. Failure leaves the served original in place and logs. A one-off admin task runs
  the same job over images uploaded before this change.
- Check `sizes` values in `ImageGallery.tsx` against the real layout (frontend, small).
- CloudFront in front of S3: later, owner's AWS setup; the backend already supports
  `MEDIA_CDN_BASE_URL`.

### 5.13 ISS-0027 Search and add-to-cart events

Decided (Q7): two anonymous PostHog events.
- `search`: term (trimmed, lowercased, max 100 chars), result count. No user id.
- `add_to_cart`: product id, brand slug, price, size.
Frontend only, through the existing PostHog provider and its consent handling; privacy policy text
names both events. The backend `product_analytics` table stays unfilled for now (builder call:
PostHog is the one source until there is a reason for a second).

### 5.14 ISS-0011, ISS-0034 Backend housekeeping

- 0011: update `system-documentation/` for articles, business dashboard, size charts, upsell,
  returns per brand, and the changes from this plan.
- 0034: items 1 (`RefundVerifier` beside `PaymentProvider`) and 7 (next feature in `OrderService`
  goes into its own class: the withdrawal service in §5.5 is that feature). Other items only when
  touched.

### 5.15 Restock: add a new size (owner request, 2026-12-10, no vault issue)

Today "Wieder auffüllen" (`vendor/_components/products/RestockPanel.tsx`) only refills existing
variants. A brand that wants to add a size it did not offer must go to the variants view in the edit
panel.

Found while checking: a product variant is only sellable with its own `ProductListing` (price,
region, drop window; `ProductListingService.createListing` takes a `variantId`). The create wizard
makes one listing per variant, but `VariantsPanel.addVariant` creates only the variant. **A size
added there today has stock but cannot be bought in the shop.**

Frontend only, the endpoints exist (`brandApi.variants.create`, `brandApi.listings.create`):
- A pure function `listingTemplateFor(variant, listings)` that picks the listing to copy for a new
  variant: the listing of an existing variant with the same colour, else any listing of the product.
  It copies price, price input mode, discount price, currency, region, drop date and the
  availability window. Unit-tested.
- `RestockPanel`: a section "Neue Größe hinzufügen": size chips (sizes the product does not have
  yet for the chosen colour), colour select (the product's existing colours), quantity. On save:
  create the variant, then its listing from the template. If the listing call fails, show
  "Größe angelegt, aber noch nicht im Shop: Preis im Bearbeiten-Bereich setzen" and keep the variant.
- `VariantsPanel.addVariant`: the same variant-plus-listing step, fixing the bug above.
- Weight of the new variant: taken from a sibling variant of the same colour, else 250 g.

### 5.16 Not in this plan

0002 (postponed), 0008 (intended, close), 0010 (later), 0014 (lawyer), 0018, 0019, 0020, 0022
(no code).

## 6. Approaches considered

- **One plan across both repos, build order by risk (chosen).** Security first, then legal duties
  that are already in force, then money and conversion, then housekeeping. Keeps cross-repo
  couplings (0029 reset, 0021 brand shipping payload, 0025/0026 product fields, 0032 DTO) visible.
- Per-repo plans: simpler to hand over, but the deploy order of 0029 and the shared DTO changes
  would be decided twice.
- Issue by issue as they come: least planning, but the legal duties would wait behind smaller fixes.

## 7. Questions for the tax adviser (0023, 0024, 0014)

1. Does Enunas have to register as a platform operator at the BZSt and report for 2026, given the
   actual 2026 sales? Deadline 31.01.2027.
2. Which brands are reportable when each is below 30 sales and 2,000 EUR? Is any report needed if
   all are exempt (nil report)?
3. Which identity fields must we collect for individual and for entity sellers, and is the
   Steuernummer enough where there is no Steuer-IdNr.?
4. § 25e UStG: is a qualified eVatR confirmation at onboarding and on change enough proof, or also
   per delivery? What do we do with brands without a VAT ID (small businesses under § 19 UStG)?
5. The § 22f recording export (`compliance/Vat22fExportService`) exists. Does it cover what the
   adviser expects?
6. (0014) Seller or intermediary: which wording in terms, invoices and brand contracts fits the
   commission model?

## 8. What is left to the builder

- Exact component structure, names, and test layout, following each repo's patterns.
- Visual styling within the design rules in `CLAUDE.md`.
- Migration numbering and the choice of image library for §5.12 (must handle JPEG, PNG, WebP input).

## 9. Builder calls made in this document (not asked, owner may still correct)

- 0027: PostHog only; `product_analytics` stays empty.
- 0033: JPEG re-encode at 2560 px instead of WebP in the backend.
- 0013: withdrawal stored separately from returns and opening a return automatically.
- 0013: lookup and submit rate limits (10 per 15 min, 5 per hour per IP).
- 0025: hiding incomplete products after the 14 days is manual, not automatic.

## 10. Sources for legal facts

- § 356a BGB: https://www.gesetze-im-internet.de/bgb/__356a.html (vault, verified 2026-12-07)
- IHK München online trade: https://www.ihk-muenchen.de/ratgeber/recht/internetrecht/onlinehandel-e-commerce/
- IHK München product safety: https://www.ihk-muenchen.de/ratgeber/produktsicherheit/neue-produktsicherheitsverordnung/
- Warranty labels (searched 2026-12-10): https://www.ihk.de/dresden/servicenavigation/presse-publikationen/meldungen/gewaehrleistungslabel-und-garan-label-werden-pflicht-7177274 ,
  https://www.ihk.de/bayreuth/hauptnavigation/service/recht/allgemeine-rechtsthemen/gewaehrleistungs-und-garantie-etikette-6994314 ,
  https://www.wko.at/handel/elektro-einrichtungsfachhandel/informationspflichten-garantien-gewaehrleistung-haendle
- § 25e UStG: https://www.gesetze-im-internet.de/ustg_1980/__25e.html ; § 13 PStTG: https://www.gesetze-im-internet.de/psttg/__13.html
