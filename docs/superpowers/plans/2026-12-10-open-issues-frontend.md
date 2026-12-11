# Open Issues 2026-12-10 (Frontend) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build every frontend part of the three open-issues specs of 2026-12-10 against the backend that is now live.

**Architecture:** Each feature puts its logic in pure, unit-tested functions under `lib/` (or the API module), and the React components only wire those to the UI. New API calls go through `lib/api/fetcher.ts`. Every new response field is optional in the types and every UI tolerates `undefined` (old-backend fallback).

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind v4, Vitest (`pnpm run test:run <file>`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-10-open-issues-frontend-handoff.md` (primary, contracts read from backend code),
`docs/superpowers/specs/2026-12-10-open-issues-design.md` (§5.6, §5.12, §5.13, §5.15 frontend parts),
`docs/superpowers/specs/2026-12-10-open-issues-backend-handoff.md` (background only). Read the handoff section of your task before starting. Where design and frontend handoff differ, the **frontend handoff wins** (it was read from the code).

## Global Constraints

- **NO git commits, NO pushes, NO `git add`, NO stash, NO checkout.** The owner commits. The working tree contains other uncommitted work (size charts, fit finder): never revert or reformat it.
- Tests first (project `CLAUDE.md`): write the test, run it, see it FAIL, implement, see it PASS. Report both outputs. Never change a test to fit the code.
- After TypeScript changes run `pnpm run build`; the task is not done until it passes. Also `pnpm run lint` on touched files.
- Run tests with an explicit file path: `pnpm run test:run <path>` (a plain run also picks up `.claude/worktrees/`).
- Keep files LF. Do not add comments, docstrings or types to code you did not change. No refactoring of untouched code.
- Design rules in `CLAUDE.md`: colours `#FFFFFF` / `#370E4D` / `#F5F5F0`, fonts League Spartan + Cormorant Garamond, `ease-out-expo`/`ease-out-quart` only, animate only transform/opacity, `prefers-reduced-motion`, visible focus states, `cn()` from `lib/utils.ts`. Follow the look of the neighbouring component in the same folder (admin tables look like `admin/_components/Returns.tsx`, PDP rows like `SizeGuideRow.tsx`).
- Customer-facing copy is German, informal "du". Copy marked *placeholder* stays exactly as given until the lawyer reviews it, and lives in one constants file per feature.
- Dates/times shown to users: `Europe/Berlin` via `Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', … })`. Money: `de-DE` EUR format, as the cart already does.
- Never show a backend `serverMessage` (English) to a user, except where this plan says to parse it.

## Review Focus

1. **Withdrawal: a `SHIPPED` item is in neither `cancelledItemIds` nor `returnNumbers`.** The receipt must list it under the third group ("Dein Widerruf ist erfasst…"), never drop it. Test in Task 2.
2. **`receivedAt` near midnight UTC.** `2026-12-10T23:30:00Z` must render as 11. Dezember 2026, 00:30:00 in any browser time zone. Test in Task 2.
3. **Threshold exactly reached, and brands judged separately.** Subtotal == threshold is free; one brand over its threshold must not make another brand free. Tests in Task 9.
4. **Admin shipping profile is a full replace.** Saving cost/country/days without the current threshold silently deletes the threshold. The form must pre-fill and always send all four. Test in Task 9.
5. **Brand defaults form: clearing a pre-filled field must send `""`**, untouched fields must be omitted, and `null` must never be sent to mean "clear". Test in Task 7.

---

### Task 0: Verify the already written §1 and §2 (done before this plan)

Already written and green: `lib/passwordReset.ts` (`validateResetInput({ email?, code, password, repeat })`, `resetErrorMessage(status)`), `authApi.resetPassword({ email, token, newPassword })`, `app/(root)/passwort-vergessen/page.tsx`; `lib/api/upsellOfferAdapter.ts` sets `LiveOffer.windowMs` (= `expiresAt − offeredAt`, fallback 600 000 ms), `OFFER_WINDOW_MS` removed from `app/(root)/angebot/[brand]/[slug]/page.tsx`.

- [ ] Run `pnpm run test:run lib/passwordReset.test.ts lib/api/modules/authApi.test.ts lib/api/upsellOfferAdapter.test.ts` → all pass.
- [ ] Run `pnpm run build` → passes. Fix only type errors caused by these changes (e.g. other `LiveOffer` literals in tests now need `windowMs`).

### Task 1: `FetchError.body`

**Files:** Modify `lib/api/fetcher.ts`; Test `lib/api/fetcher.test.ts` (append).

**Interfaces:** Produces `FetchError.body?: unknown` — the parsed JSON error body (undefined when not JSON). Constructor gets it as a 6th optional parameter.

- [ ] Test `keeps the parsed error body for callers that need extra fields`: mock fetch → 409 with `{ status: 409, code: 'DEADLINE_PASSED', message: 'x', path: '/public/withdrawals', items: [{ itemId: 41, reasonNotWithdrawable: 'DEADLINE_PASSED' }] }`; expect `(err as FetchError).body` to `toEqual` that object, and `.code` still `'DEADLINE_PASSED'`.
- [ ] Test `body is undefined for a non-JSON error`: 502 with text `Bad Gateway` → `body` undefined.
- [ ] Run, see FAIL; implement; run, see PASS; build.

### Task 2: Withdrawal API and pure logic (ISS-0013, handoff §2)

**Files:** Create `lib/api/modules/withdrawalApi.ts`, `lib/withdrawal.ts`, `lib/withdrawalCopy.ts`; Tests `lib/api/modules/withdrawalApi.test.ts`, `lib/withdrawal.test.ts`.

**Interfaces (Produces):**
```ts
// withdrawalApi.ts — all public routes use { auth: false } except admin.list
type WithdrawalItemStatus = 'NOT_SHIPPED' | 'SHIPPED' | 'DELIVERED'
type NotWithdrawableReason = 'CANCELLED' | 'ALREADY_WITHDRAWN' | 'ALREADY_RETURNED' | 'DEADLINE_PASSED'
interface WithdrawalLookupItem { itemId: number; productName: string; brandName: string; size: string | null; color: string | null; quantity: number; status: WithdrawalItemStatus; deadline: string | null; withdrawable: boolean; reasonNotWithdrawable: NotWithdrawableReason | null }
interface WithdrawalLookup { orderNumber: string; items: WithdrawalLookupItem[] }
interface WithdrawalReceipt { declarationId: number; receivedAt: string; orderNumber: string; returnNumbers: string[] }   // no cancelledItemIds (spec changed 2026-12-10: nothing is refunded at submit)
interface AdminWithdrawal { declarationId: number; orderNumber: string; email: string; receivedAt: string; items: WithdrawalLookupItem[]; refundOpen: boolean; note: string | null }
withdrawalApi.lookup(orderNumber: string, email: string): Promise<WithdrawalLookup>          // POST /public/withdrawals/lookup
withdrawalApi.submit(dto: { orderNumber: string; email: string; itemIds: number[]; note?: string }): Promise<WithdrawalReceipt> // POST /public/withdrawals
withdrawalApi.adminList(page?: number): Promise<{ content: AdminWithdrawal[]; totalPages: number }> // GET /admin/withdrawals?page=&size=50
withdrawalApi.adminRefund(declarationId: number): Promise<AdminWithdrawal> // POST /admin/withdrawals/{id}/refund, no body
// withdrawal.ts
receiptGroups(selected: WithdrawalLookupItem[], receipt: WithdrawalReceipt): { returning: WithdrawalLookupItem[]; recorded: WithdrawalLookupItem[] }
withdrawalErrorMessage(err: unknown): string
blockedReasons(err: unknown): Map<number, NotWithdrawableReason> // from FetchError.body.items on a 409
formatReceivedAt(iso: string): string
formatDeadline(date: string): string   // '2026-12-31' → '31.12.2026'
```
`withdrawalCopy.ts` holds all strings of §2 as one exported object (placeholders): status texts `NOT_SHIPPED` "noch nicht versendet, wir erstatten nach Prüfung", `SHIPPED` "unterwegs", `DELIVERED` "zugestellt, Rücksendung folgt"; reason texts (`CANCELLED` "Storniert", `ALREADY_WITHDRAWN` "Bereits widerrufen", `ALREADY_RETURNED` "Bereits zurückgegeben", `DEADLINE_PASSED` "Widerrufsfrist abgelaufen am {date}"); labels "Vertrag widerrufen", "Widerruf bestätigen", "Dein Widerruf ist eingegangen", recorded group "Dein Widerruf ist erfasst. Wir melden uns zur Erstattung bzw. Rücksendung."; returning group "Rücksendung angelegt: {returnNumbers}" with a pointer to the return instructions; never say "erstattet" on the receipt; errors below.

`receiptGroups`: `returning` = selected items with status `DELIVERED` when `returnNumbers` is non-empty (the receipt does not map return numbers to items). `recorded` = every other selected item (NOT_SHIPPED and SHIPPED); the page words each by its lookup `status`.

- [ ] API tests: URL, method, body, `auth: false` (no `Authorization` header even with a token in localStorage) for lookup and submit; admin list sends the header and `page=0&size=50`; `orderNumber` and `email` are trimmed.
- [ ] `receiptGroups` tests: a DELIVERED item with `returnNumbers: ['RET-1']` → returning; **a SHIPPED item → recorded**; a NOT_SHIPPED item → recorded; a DELIVERED item with empty `returnNumbers` → recorded; the groups together contain every selected item exactly once.
- [ ] API test: `adminRefund(7)` → POST `/admin/withdrawals/7/refund`, auth header, no body.
- [ ] `withdrawalErrorMessage`: 404 → "Wir finden keine Bestellung zu diesen Angaben."; 409 with serverMessage "Diese Bestellung ist noch nicht bezahlt." → "Die Bestellung ist noch nicht bezahlt."; 409 with `body.items` → "Mindestens ein Artikel kann nicht widerrufen werden."; 429 → "Zu viele Versuche, bitte später erneut."; 400 "Ein gewählter Artikel gehört nicht zu dieser Bestellung." passes through; other → generic.
- [ ] `blockedReasons`: maps `body.items` to `Map {41 => 'DEADLINE_PASSED'}`; empty map for non-409 or missing items.
- [ ] `formatReceivedAt('2026-12-10T23:30:00Z')` contains `11. Dezember 2026` and `00:30:00` (run the test with `process.env.TZ` unchanged; the function must pass `timeZone: 'Europe/Berlin'`). `formatDeadline('2026-12-31')` → `'31.12.2026'` (no time zone shift: parse as a calendar date, not `new Date()` midnight UTC).
- [ ] FAIL → implement → PASS → build.

### Task 3: Withdrawal page `/widerruf`

**Files:** Create `app/(root)/widerruf/page.tsx` (+ components under `app/(root)/widerruf/components/` if over ~250 lines).
**Consumes:** Task 2 everything; `customerApi`/`authApi.getMe` for the logged-in email.

- Step 1 form: order number, email, optional note (max 1000, counter). Pre-fill order number from `?order=`; when logged in (token in localStorage), pre-fill email from `GET /users/me` (`authApi.getMe().email`); the user can edit both. No login required. Wrap `useSearchParams` in `Suspense`.
- After lookup: per-item rows with checkboxes. Withdrawable items checked by default; non-withdrawable disabled with the reason text (`DEADLINE_PASSED` with `formatDeadline(deadline)`); status text per item. "Weiter" disabled while nothing selected.
- Step 2: summary of the selected items + note + button "Widerruf bestätigen". On 409 with items: go back to the item list, mark those items with their reasons (`blockedReasons`) and uncheck them.
- Step 3: "Dein Widerruf ist eingegangen", `formatReceivedAt(receivedAt)`, the two `receiptGroups` (hide empty ones; never promise a refund), line that a confirmation email was sent. Keep the selected items from step 1 in state (the response does not echo them).
- Layout like `app/(root)/passwort-vergessen/page.tsx` (Navbar, Footer, `max-w` column), but wider (`max-w-2xl`).
- [ ] Build passes; manual check in the browser on dev server: the three steps render, the `?order=` pre-fill works, a wrong email shows the 404 text.

### Task 4: Entry points: footer and account orders

**Files:** Modify `app/Homepage/components/footer.tsx`, `app/(root)/account/components/Bestellungen.tsx` (and the order detail view inside it if separate).

- Footer: own line "Vertrag widerrufen" linking `/widerruf`, purple (`text-enunas-purple`), above the legal links, on every page that uses this footer. Visible focus state.
- Account: per order (paid orders only, i.e. not `PENDING`/`PAYMENT_FAILED` per the existing status set) an entry "Vertrag widerrufen" → `/widerruf?order=<orderNumber>`. Existing return request stays untouched.
- [ ] Build passes; check both links in the browser.

### Task 5: Admin withdrawals list

**Files:** Create `app/(dashboard)/dashboard/admin/_components/Withdrawals.tsx`; Modify `app/(dashboard)/dashboard/admin/page.tsx` (new tab `withdrawals`, label "Widerrufe", placed right after "Rückgaben").
**Consumes:** `withdrawalApi.adminList`, `formatReceivedAt`.

- Table newest first: Eingang (Berlin), Bestellung, E-Mail, items (name, brand, size/colour, status text; `reasonNotWithdrawable: 'CANCELLED'` = "erstattet"), Notiz. Rows with `refundOpen` highlighted (to-do).
- Button "Erstatten" only when `refundOpen`: confirm dialog "Hat der Brand bestätigt, dass nichts versendet wurde?", then `withdrawalApi.adminRefund`; replace the row with the response. 409 "Nichts zu erstatten: …" and Mollie errors: show the backend `message` (German from backend per handoff §2.3), reload the row; 404 → reload list. Pagination like other admin tables if they have it, else "Mehr laden" while `page < totalPages - 1`. Loading, empty ("Keine Widerrufe") and error states.
- [ ] Build passes; check in the browser as admin (owner logs in).

### Task 6: Product safety on the product page (ISS-0025, handoff §3.1)

**Files:** Modify `lib/api/productResponseAdapter.ts`, `types/api.ts` (`ApiProduct`), `app/(root)/bekleidung/[brand]/[slug]/types/product.ts`, `app/(root)/bekleidung/[brand]/[slug]/page.tsx` (mapping, if it maps fields), `ProductDetails.tsx`; Create `app/(root)/bekleidung/[brand]/[slug]/components/ProductSafetyRow.tsx`, `lib/productSafety.ts`; Tests `lib/api/productResponseAdapter.test.ts` (append), `lib/productSafety.test.ts`.

**Interfaces (Produces):**
```ts
interface ProductSafety { manufacturerName: string | null; manufacturerAddress: string | null; manufacturerEmail: string | null; euResponsibleName: string | null; euResponsibleAddress: string | null; euResponsibleEmail: string | null; safetyInformation: string | null; complete: boolean }
ApiProduct.productSafety: ProductSafety | null      // adapter: raw ?? null
ApiProduct.producerGuaranteeYears: number | null    // adapter: raw ?? null
safetyRowContent(s: ProductSafety | null, sku: string | null): { manufacturer: string[]; euResponsible: string[] | null; safetyInformation: string | null; sku: string | null } | null
```
- [ ] Adapter tests: fields pass through; `undefined` (old backend) → `null` for both.
- [ ] `safetyRowContent` tests: `null` → `null` (row hidden); manufacturer lines skip `null` fields; `euResponsible` is `null` when all three EU fields are null; `complete: false` changes nothing visible (no "unvollständig").
- [ ] Row: collapsible like `SizeGuideRow`, title "Produktsicherheit", groups "Hersteller", "Verantwortliche Person in der EU", "Sicherheitshinweise", "Artikelnummer: {sku of selected variant}". Placed directly after `SizeGuideRow` in `ProductDetails.tsx`.
- [ ] FAIL → implement → PASS → build; check on a product page.

### Task 7: Warranty notice slot and label (ISS-0026, handoff §3.1)

**Files:** Create `components/legal/WarrantyNotice.tsx`, `lib/warrantyNotice.ts`; Test `lib/warrantyNotice.test.ts`; Modify `ProductDetails.tsx` (next to/below `ImageGallery`), `app/(root)/cart/components/CartSidebar.tsx`, `CartSummary.tsx`.

**Interfaces:** `<WarrantyNotice guaranteeYears?: number | null variant: 'product' | 'cart' />`; `warrantySlotMode(env: { nodeEnv: string; assetAvailable: boolean }): 'asset' | 'devPlaceholder' | 'hidden'`.
- Owner decision: until the official EU asset exists, production renders **nothing**; development shows a dashed outline box "Platzhalter: harmonisierter Hinweis (EU 2025/1960), Asset fehlt" (+ "Label: {n} Jahre" when years set). `assetAvailable` is a constant `WARRANTY_ASSET_AVAILABLE = false` in `lib/warrantyNotice.ts`, so adding the asset is a one-file change. Do not draw or reword the EU graphic.
- [ ] Tests: production + no asset → `'hidden'`; development + no asset → `'devPlaceholder'`; asset → `'asset'` in both.
- [ ] FAIL → implement → PASS → build.

### Task 8: Safety fields in vendor and admin forms (handoff §3.2, §3.3)

**Files:** Create `lib/productSafetyForm.ts` (+ test), `app/(dashboard)/dashboard/_shared/SafetyFields.tsx` (or the nearest existing shared folder for dashboard components; check first); Modify `lib/api/modules/brandApi.ts` (brand `me` type + update DTO, product create/update DTO), `lib/api/modules/adminApi.ts`, `types/api.ts` (`ApiBrandPartner`, `AdminBrand`), `vendor/_components/Settings.tsx`, `vendor/_components/products/EditPanel.tsx`, `CreateWizard.tsx`, `admin/_components/Brands.tsx`, `admin/_components/Products.tsx`.

**Interfaces (Produces):**
```ts
const SAFETY_CONTACT_FIELDS = ['manufacturerName','manufacturerAddress','manufacturerEmail','euResponsibleName','euResponsibleAddress','euResponsibleEmail'] as const
type SafetyForm = Record<typeof SAFETY_CONTACT_FIELDS[number], string> & { safetyInformation?: string; producerGuaranteeYears?: string }
safetyPatch(form: SafetyForm, initial: Partial<SafetyForm>): Record<string, string | number>  // only changed fields; emptied → ''; years as integer
isEuCountry(code: string | null | undefined): boolean   // EU-27 ISO codes; unknown/empty → true (do not demand EU person without a country)
validationField(serverMessage: string): string | null   // 'operators.manufacturerEmail: must be …' → 'manufacturerEmail'; 'safetyInformation: size …' → 'safetyInformation'
parseMissingSafety(serverMessage: string): string[]      // 'Produktsicherheitsangaben unvollständig: manufacturerName, manufacturerAddress' → ['manufacturerName','manufacturerAddress']; other → []
SAFETY_FIELD_LABELS: Record<string, string>              // German labels, e.g. manufacturerEmail → 'E-Mail des Herstellers'
```
- [ ] Tests: `safetyPatch` with initial `{manufacturerName:'A'}` and form name `''` → `{ manufacturerName: '' }`; untouched → `{}`; never contains `null`; years `'5'` → `5`, `''` → omitted. `isEuCountry('DE')` true, `('US')` false, `('')` true. `validationField` both prefixes. `parseMissingSafety` both cases.
- Limits client-side: each contact field max 500, emails valid when non-empty, `safetyInformation` max 4000, years integer 1–30.
- Brand defaults (`Settings.tsx`, `PATCH /brandpartner/me`; admin `Brands.tsx`, `PATCH /admin/brands/{id}` alongside the existing Stammdaten): pre-fill from the brand response; EU group shown only when `!isEuCountry(addressCountry)`.
- Product overrides (`EditPanel.tsx`, `CreateWizard.tsx`, admin `Products.tsx` edit): collapsed section "Produktsicherheit (optional)", fields start empty with hint "leer = Standard der Marke" and the resolved value from `productSafety` as hint text; plus `safetyInformation` and `producerGuaranteeYears` with the note "Einmal gesetzt, kann die Garantiedauer nicht entfernt werden." Use `safetyPatch(form, {})`.
- Map 400 validation messages to the field via `validationField`.
- Admin approve (`Products.tsx`): on 409 use `parseMissingSafety` and show "Produktsicherheitsangaben unvollständig: {labels}"; product state unchanged.
- Admin list: `adminApi.products.safetyIncomplete(): Promise<SafetyIncompleteRow[]>` (`GET /admin/products/safety-incomplete`, plain array) and `adminApi.brands.safetyReminder(brandId): Promise<void>` (`POST /admin/brands/{id}/safety-reminder`, 204; 409 → "Marke hat keine unvollständigen Produkte"). Table "Produktsicherheit unvollständig" grouped by brand in `Products.tsx` (a sub-view/filter), missing fields as labels, last reminder date (Berlin) or "noch nicht erinnert", button "Erinnerung senden" per brand, then reload.
- [ ] FAIL → implement → PASS → build; check forms in the browser.

### Task 9: Free shipping per brand in the cart (ISS-0021, handoff §4, design §5.6)

**Files:** Modify `lib/pricing.ts` (+ `lib/pricing.test.ts`), `lib/api/modules/publicBrandApi.ts` (+ test), `CartSidebar.tsx`, `CartSummary.tsx`, `app/(root)/checkout/page.tsx` (estimate call only), `lib/api/modules/adminApi.ts` `setShippingProfile`, `admin/_components/Brands.tsx` shipping form, the returns/shipping FAQ page (`app/(root)/(footer)/faqs/` or `lieferung-…`); Create `hooks/useBrandShipping.ts`.

**Interfaces (Produces):**
```ts
interface BrandShipping { cost: number; freeShippingThreshold: number | null }
PublicBrand.shipping?: BrandShipping                      // undefined on old backend
publicBrandApi.getShipping(brandName: string): Promise<BrandShipping> // GET /brands/slug/{generateSlug(brandName)}/public-profile; missing block, 404 or error → { cost: STANDARD_SHIPPING, freeShippingThreshold: null }
interface BrandShippingLine { brand: string; subtotal: number; cost: number; free: boolean; remaining: number | null }
brandShippingLines(items: { brand: string; price: number; quantity: number }[], profiles: Record<string, BrandShipping | undefined>): BrandShippingLine[]
estimateShipping(items: { brand: string; price: number; quantity: number }[], profiles?: Record<string, BrandShipping | undefined>): number  // sum of line costs; no profiles → 5 per brand as today
useBrandShipping(brands: string[]): Record<string, BrandShipping | undefined> // fetches once per brand name, caches in module scope
adminApi.brands.setShippingProfile(id, { shippingCost: number | null; freeShippingThreshold: number | null; originCountry: string; avgShippingDays: number })
```
- [ ] Tests `brandShippingLines`: below threshold (99.99 vs 100) → cost 5, remaining 0.01; **equal (100) → free, cost 0**; above → free; no threshold → cost, remaining null; brand rate 0 → free; **two brands, one over its threshold, the other pays its rate**; missing profile → 5, no threshold. Subtotal = Σ price × quantity per brand (cart prices are already after line discounts). Round to cents.
- [ ] Test `estimateShipping` without profiles → 5 × distinct brands (existing tests still pass).
- [ ] Test `publicBrandApi.getShipping`: reads `shipping`; falls back on missing block and on 404.
- [ ] Test `setShippingProfile` body always has all four keys, `freeShippingThreshold: null` included.
- Cart UI (Sidebar and Summary): under each brand group "Versand {brand}: 5,00 €" or "Versand {brand}: kostenlos"; when `remaining` > 0 "Noch {remaining} bis zum kostenlosen Versand bei {brand}"; once "Jede Marke versendet selbst, daher Versand pro Marke."; total shipping uses `estimateShipping(items, profiles)`. Under the "Zur Kasse" CTA: "Für die Bestellung ist ein Konto nötig" (design §5.6). Checkout keeps using `/orders/preview` as the confirmed figure; an unknown `shippingBreakdown` method (e.g. `BRAND_FREE_SHIPPING_THRESHOLD`) is shown generically.
- Admin shipping form: add "Kostenloser Versand ab (€)" (empty = none, min 0.01). Pre-fill cost and threshold from `publicBrandApi.getShipping` when the brand object lacks them (GET /admin/brands does not return the profile); always send all four.
- FAQ: one sentence (returns section): "Gibst du Artikel zurück und fällt der Bestellwert einer Marke dadurch unter ihre Grenze für kostenlosen Versand, berechnen wir den Versand nicht nachträglich."
- [ ] FAIL → implement → PASS → build; check the cart in the browser.

### Task 10: Seller identity fields (ISS-0023/0024, handoff §5.1)

**Files:** Modify `lib/api/modules/brandApi.ts`, `types/api.ts`, `lib/brandSettingsValidation.ts` (+ test), `app/(dashboard)/dashboard/register/page.tsx`, `vendor/_components/Settings.tsx`, `admin/_components/Brands.tsx` (read-only display).

**Interfaces:** fields `sellerType?: 'INDIVIDUAL' | 'ENTITY' | null`, `dateOfBirth?: string | null`, `taxIdentificationNumber?: string | null`, `businessRegistrationNumber?: string | null`; `parseMissingIdentity(serverMessage: string): string[]` ('Seller identity incomplete, missing: sellerType, taxIdentificationNumber' → ['sellerType','taxIdentificationNumber']; other → []); `IDENTITY_REQUIRED = false` constant (one-line switch later).
- [ ] Tests: `parseMissingIdentity` both cases; validation: tax ids max 64; `dateOfBirth` only for INDIVIDUAL and not in the future; `businessRegistrationNumber` only for ENTITY; with `IDENTITY_REQUIRED = false` nothing is required.
- UI: optional fields with banner "Für die steuerliche Meldung benötigt"; sellerType as two radio options "Privatperson" / "Unternehmen" that switch which of dateOfBirth / Handelsregisternummer is shown. On a 400 matching the parser: mark exactly those fields, banner turns into the error state. PATCH sends only changed fields (null/omitted keeps).
- Admin brand detail: shows the four fields read-only.
- [ ] FAIL → implement → PASS → build.

### Task 11: VAT ID check (handoff §5.2)

**Files:** Modify `lib/api/modules/adminApi.ts` (+ test), `types/api.ts` (`AdminBrand.vatIdVerifiedAt?: string | null`, `vatIdVerificationResult?: string | null`), `admin/_components/Brands.tsx`; Create `lib/vatCheck.ts` (+ test).

**Interfaces:** `adminApi.brands.verifyVatId(id): Promise<AdminBrand>` (`POST /admin/brands/{id}/verify-vat-id`); `vatCheckOutcome(before: string | null | undefined, after: AdminBrand | Error): 'checked' | 'skipped' | 'unavailable' | 'error'` (unchanged `vatIdVerifiedAt` → skipped; FetchError 502 → unavailable).
- [ ] Tests for all four outcomes.
- UI: button "USt-IdNr. prüfen" with spinner (up to 15 s, button disabled meanwhile), "Zuletzt geprüft: {Berlin}" or "Noch nicht geprüft", collapsible "Rohantwort" (`<pre>` of the raw string, not parsed). Messages: skipped "Keine Prüfung möglich: USt-IdNr. fehlt oder nicht konfiguriert"; unavailable "Der Prüfdienst ist gerade nicht erreichbar."
- [ ] FAIL → implement → PASS → build.

### Task 12: PStTG report (handoff §5.3)

**Files:** Create `lib/api/modules/taxReportApi.ts` (+ test), `app/(dashboard)/dashboard/admin/_components/business/PstgReport.tsx` (check `business/` folder pattern); Modify the admin Business view to include it.

**Interfaces:** `taxReportApi.get(year: number): Promise<PstgRow[]>` (`GET /admin/tax/pstg-report?year=`); `taxReportApi.downloadCsv(year: number): Promise<Blob>` (same URL `&format=csv`, auth header via raw fetch like `adminApi.brands.export22f`); `PstgRow` per handoff §5.3.
- [ ] Tests: URLs and auth header; CSV non-ok → throws.
- UI: year select (current year and 2 back, default previous year if before Feb, else current), table brand/total consideration/sales/fees, badge "befreit" when `exempt`, badge "{n} Angaben fehlen" with tooltip list when `missingFields` non-empty, button "CSV herunterladen" saving `pstg-report-{year}.csv`, label "Entwurf für den Steuerberater, kein amtliches Meldeformat".
- [ ] FAIL → implement → PASS → build.

### Task 13: Anonymous PostHog events (ISS-0027, design §5.13)

**Files:** Create `lib/analyticsEvents.ts` (+ test); Modify `app/Homepage/components/navbar.tsx` and `app/(root)/drop/components/navbar.tsx` (search), `app/context/CartContext.tsx` `addToCart`, `app/(root)/(footer)/datenschutzerklaerung/page.tsx` (PostHog section).

**Interfaces:** `searchEvent(term: string, resultCount: number): { term: string; result_count: number } | null` (trim, lowercase, max 100 chars; empty → null); `addToCartEvent(item: { productId: string; brand: string; price: number; size: string }): { product_id: string; brand_slug: string; price: number; size: string }` (`brand_slug` via `generateSlug`); `capture(name, props)` wrapper calling `posthog.capture` only when posthog is loaded.
- [ ] Tests: trimming/lowercasing/truncation, empty → null, brand slug for "Müller & Söhne" style names.
- Fire `search` once per executed search (after results arrive, not per keystroke). No user id, no email. Privacy text: name both events and their fields in the existing PostHog section.
- [ ] FAIL → implement → PASS → build.

### Task 14: Restock adds a new size; VariantsPanel listing bug (design §5.15)

**Files:** Create `lib/listingTemplate.ts` (+ test); Modify `vendor/_components/products/RestockPanel.tsx`, `VariantsPanel.tsx`.

**Interfaces:** `listingTemplateFor(variant: { color: string }, variants: { id: number|string; color: string }[], listings: ApiListing[]): CreateListingDto | null` (listing of a variant with the same colour, else any listing of the product, else null; copies price, priceInputMode, discountPrice, currency, region, dropDate, availableFrom, availableUntil; never copies id/variantId); `newVariantWeight(color, variants): number` (sibling of same colour, else 250).
- [ ] Tests: same-colour preferred; fallback to any; none → null; copied fields exact; weight sibling vs 250.
- RestockPanel section "Neue Größe hinzufügen": colour select (existing colours), size chips (sizes this colour does not have yet), quantity; save = create variant then listing; on listing failure show "Größe angelegt, aber noch nicht im Shop: Preis im Bearbeiten-Bereich setzen" and keep the variant. `VariantsPanel.addVariant` does the same variant-plus-listing step.
- [ ] FAIL → implement → PASS → build.

### Task 15: Gallery `sizes` check (design §5.12)

**Files:** `app/(root)/bekleidung/[brand]/[slug]/components/ImageGallery.tsx`.
- Measure the rendered gallery width at 375, 768, 1280, 1920 px in the browser; set `sizes` to match (today `100vw` and `(min-width: 1024px) 60vw, 100vw`). Change only if off by more than ~15 %. Existing `ImageGallery.test.tsx` must still pass.

### Task 16: Final verification

- [ ] `pnpm run test:run lib app components hooks` (not `.claude/`) → all pass.
- [ ] `pnpm run build` and `pnpm run lint` → pass.
- [ ] Browser click-through against the prod API with the test accounts: reset password (request only), cart shipping lines, PDP safety row, `/widerruf` lookup with a wrong email (404 text). Data-writing steps (withdrawal submit, safety reminder, VAT check) only after the owner says yes.
- [ ] Report: per task red/green output, what was verified in the browser, and the vault updates the owner should make (statuses of ISS-0013/0021/0023/0024/0025/0026/0027/0029/0031/0032/0033).
