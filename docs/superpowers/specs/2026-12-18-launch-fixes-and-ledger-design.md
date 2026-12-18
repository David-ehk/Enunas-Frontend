# Launch fixes and ledger hardening: design

Date: 2026-12-18. Approved by the user in conversation the same day, then grilled (Q1–Q9, all recommendations adopted).

## Decisions from the grilling round (binding, override anything below that conflicts)
1. **Commits:** when everything is green and verified, commit locally in both repos. **Never push.** Backend `master` push auto-deploys to production. Hand the user a pre-push SQL check for existing rows against the new trigger and the `booking_date` NOT NULL.
2. **Replacing tests:** allowed only for three groups, and each replaced assertion is named in the report: the warranty "hidden in production" tests; the "missing manufacturer data is refused" tests (brand and admin); the ledger tests expecting one reversal row per brand. Any other failing test is a stop-and-report.
3. **Negative balance from a chargeback:** also email the admin when a booked chargeback leaves the brand's balance below zero. Reuse the mail path of `DriftAlertJob`.
4. **Mollie chargeback fee:** Enunas bears it; not booked.
5. **Missing-manufacturer banner:** stays as a calm, optional hint with "Jetzt eintragen" (as in section 3).
6. **`Enunas.md` decisions:** add "2026-12-18: the brand bears chargebacks, taken off its next payout" (the user agreed).
7. **Models:** a fresh Sonnet implementer and a Sonnet reviewer per task; one final Opus review over everything.
8. **Chargeback on an order with earlier refunds or returns:** book automatically **only** if the order has no `REFUND_REVERSAL` row yet (any brand). Otherwise save the alert with the note "nicht gebucht – Bestellung hat bereits Erstattungen, manuell prüfen" and book nothing.
9. **Chargeback booking fails:** catch the exception, save the alert with the note "nicht gebucht – manuell prüfen: <reason>", and return normally (no Mollie retry). A chargeback must never be missing from the admin screen. One test for it.

Builder-check facts: `RefundQuote.Line` already carries the money split per line (no proportional split for returns). The only bulk update on ledger rows is `markAsAvailable` (`status`, `moved_to_available`). `LedgerFigures` treats `created_at` as UTC: use that for the backfill.

Repos:
- Frontend `C:\dev\enunas` (Next.js 16, pnpm, vitest). Rules: `CLAUDE.md`.
- Backend `C:\Users\david\OneDrive\Desktop\EnunasBackend` (Spring Boot, Flyway, `./mvnw test`, needs Docker). Rules: `CLAUDE.md` and `backend/CLAUDE.md`.

Vault: `C:\Users\david\OneDrive\Dokumente\Obsidian\Business\Enunas AI Operating System\12_ISSUES\`.

## Intent
Enunas launches to customers with **German brands only**. This work does two things:
- It closes the launch-relevant gaps the user picked from the 16 high-priority issues.
- It makes the ledger trustworthy before the first real brand payouts.

Taxes, backups and brand paperwork are the user's own tasks and are not code.

## Goals
1. **Terms (ISS-0014).** The AGB match what the shop does. Enunas is the seller and the code is correct, so only the text changes.
2. **Warranty notice (ISS-0044 / ISS-0026).** The EU harmonised notice on the statutory warranty is reachable before purchase, on the product page and in checkout. It has been mandatory since 27 Sep 2026.
3. **Product safety (ISS-0025 / ISS-0043 / ISS-0036).**
   - Brands can create and activate products without manufacturer data.
   - Manufacturer data stays optional and shows small when present.
4. **Ledger (ISS-0041), gaps 1, 2, 3 and 5:**
   - per-item reversal links,
   - append-only enforced by the database,
   - a Berlin booking date,
   - chargebacks booked against the brand.
5. **Vault.** Issue notes and `Issues.md` reflect the user's decisions of 2026-12-18.

## Non-goals
- The monthly CSV export for the tax adviser (ISS-0041 gap 4). It comes later.
- Reverse charge and foreign brands (ISS-0035). The MVP is German brands only, and nothing is built for that guard either.
- Visitor analytics (ISS-0050), packaging registration (ISS-0018), market proof (ISS-0022), platform tax reporting (ISS-0024), backups (ISS-0017): vault updates only.
- Booking Mollie's chargeback fee.
- The warranty notice in the order confirmation email (backend email template). Record it as a follow-up in the vault.
- Changes to the FAQ (it names Amex and Sofortüberweisung) and to the cart footer payment logos. Mention them only; Hard Constraint 1.

## Anti-goals
- **Editing the official notice in any way.** Annex I says no element may be edited, and online it must be in colour (RGB).
- **A big warranty banner.** The user wants legal elements small and quiet.
- **Changing existing ledger rows' amounts, or deleting rows,** in a migration. Backfilling the new `booking_date` column is the only allowed write.
- **Breaking idempotency.** A redelivered Mollie webhook must never book a reversal twice.
- **Weakening tests.** When a requirement changed, the old test that encodes it is replaced, and the implementer says so in their report.

## Constraints
- Test first for every behaviour (red → green). The output of both phases goes in each task report.
- Frontend:
  - `pnpm run build` must pass.
  - The Enunas design rules in `CLAUDE.md` apply: colours, League Spartan and Cormorant, `ease-out-expo`, `next/image`.
- Backend:
  - `./mvnw test` must pass.
  - Implementers follow `ponytail` (shortest, most reused diff), per the backend `CLAUDE.md`.
  - New Flyway migrations come after V57, so the next is V58.
- **No commits** in either repo.

## Approaches considered
- **Chargeback.**
  - (A) The brand bears it through the existing full-order reversal. **Picked by the user.**
  - (B) Enunas bears it as its own loss.
  - (C) An admin decides per case.
- **Append-only.**
  - A database trigger. **Picked**, because it also stops SQL run outside the app.
  - Alternative: JPA `@Immutable` / no setters. That doesn't stop raw SQL, and the entity already has no setters.
- **Booking date.**
  - A stored column, set in Europe/Berlin. **Picked**, so reports never depend on the server's time zone.
  - Alternative: set the JVM time zone. Implicit and fragile.
- **Warranty notice.**
  - A small text trigger that opens a side panel with the unchanged official image. **Picked.** It follows the existing "Herstellerangaben anzeigen" pattern.
  - Alternative: the image inline. Too large for the page, and it can't be shrunk without becoming unreadable.

## Design

### 1. AGB (done in the session, keep)
In `app/(root)/(footer)/agbs/page.tsx`:
- §3 payment methods: "Kreditkarte (Visa, Mastercard), PayPal, Klarna und Apple Pay."
- The Klarna sentence: "Bei Zahlung über Klarna gelten ergänzend die Bedingungen von Klarna."
- Meta: "Fassung 2.1", "Gültig ab Dezember 2026".

This matches checkout `app/(root)/checkout/page.tsx` (~410–440). No further change.

### 2. Warranty notice (frontend)
**Asset:** `public/assets/legal/gesetzliche-gewaehrleistung.jpg`, already saved.
- It is the German colour version of Regulation (EU) 2025/1960, Annex I, taken from EUR-Lex on 2026-12-18 (1219×1668).
- Use it unchanged.

**Component:** `components/legal/WarrantyNotice.tsx` is currently unused; rewrite it.
- No props needed.
- It renders a `Sheet` (`components/ui/sheet`).
- **Trigger:** a `<button>` whose accessible name contains "Gesetzliche Gewährleistung". The visible text is e.g. "Gesetzliche Gewährleistung: mindestens 2 Jahre".
  - Size 11–12px, League Spartan, `text-enunas-purple`, underline offset.
  - Copy the class string of the "Herstellerangaben anzeigen" trigger in `ProductDetails.tsx` (~735).
- **Content:**
  - `SheetTitle` "Gesetzliche Gewährleistung".
  - `next/image` of the asset with alt "Gesetzliche Gewährleistung – harmonisierte Mitteilung der EU", full panel width, intrinsic aspect ratio.
- **Test:** `components/legal/WarrantyNotice.test.tsx` already exists and fails (red confirmed).
  - It clicks the button named /gesetzliche gewährleistung/i.
  - It expects an img named the same, whose `src` contains `gesetzliche-gewaehrleistung`.
  - If `next/image` needs a mock in jsdom, follow how other component tests handle it, without weakening the assertion.
- **Remove** `lib/warrantyNotice.ts` and `lib/warrantyNotice.test.ts`. They encode the old "hidden until the asset exists" rule; the requirement changed. Say so in the report.

**Placement:**
- **Product page,** `app/(root)/bekleidung/[brand]/[slug]/components/ProductDetails.tsx`: directly under the price note, in both price branches (discounted ~570, regular ~585). Centred like the note.
- **Checkout:** once in the order summary of `app/(root)/checkout/page.tsx`, near the totals. Desktop and mobile summary if they are separate.

### 3. Remove the product safety block
**Backend:**
- Remove `product.requireCompleteSafety()` from `ProductService.java:84` and `AdminService.java:194`.
- Remove the `safetyGuard` capture and run calls from `ProductService.java:227/236` and `AdminService.java:163` (and its `.run()`).
- If `requireCompleteSafety`, `safetyGuard`, `rejectIfMissing` and `missingSafetyFields` in `Product.java` end up unused, remove them.
  - **Keep** `missingSafetyFields` if `ProductSafetyDto.resolve` or anything else uses it.
- Keep all data fields, the DTOs and the "safety status" exposure.
- **Tests:**
  - Write new tests first: a brand without manufacturer data can create a product and set it ACTIVE (brand route); an admin can do the same (admin route).
  - Then replace the rejection assertions in `ProductSafetyIntegrationTest` and `AdminProductSafetyIntegrationTest` (the requirement changed; report it).
  - Also check `ProductSizeChartIntegrationTest`, which failed on the old block.

**Frontend:**
- `app/(dashboard)/dashboard/vendor/_components/products/CreateWizard.tsx`:
  - Remove the step-1 gate at ~227 (`brandDefaults === 'missing' && !otherMaker`).
  - Reword the notice at ~508 as optional.
  - Keep the server-error mapping at ~300.
- `app/(dashboard)/dashboard/vendor/page.tsx` ~121–131: the banner becomes non-blocking.
  - Text: "Herstellerangaben (optional)" / "Sie erscheinen klein auf der Produktseite. Du trägst sie nur einmal ein."
  - Keep the "Jetzt eintragen" button; use a neutral style instead of amber, e.g. `bg-enunas-off-white` with a gray border.
- `lib/productSafetyForm.ts` (`SAFETY_BANNER` etc.): adjust any wording that says creation is blocked.
- Tests: a test for the wizard gate if one exists, or one new test that a brand with `missing` defaults can move past step 1. Prefer a pure function if the gate logic lives in `lib/`.

### 4. Ledger (backend)

#### 4.1 Per-item reversal links (gap 1)
**Today:** `recordReturnReversal`, `recordItemCancellationReversal`, `reverseProductEntries` (~340–351) and `reverseShippingEntries` (~365–381) in `LedgerService` write **one** reversal row per brand. It points to `originals.get(0)`.

**New:** write one reversal row **per original row reversed**, each with `reversalOfEntryId` = that original's id and `orderItemId` = the original's item.
- **Item cancellation:** one row per cancelled item. Use that item's own amounts, which are already summed per item in the loop.
- **Return (`RefundQuote`):** one row per `quote.lines()` entry, using each line's amounts.
  - **Builder:** check what `RefundQuote.lines()` carries per line. If it holds no per-line money split, split the quote's totals proportionally by line and put the rounding remainder on the last line, so the sums equal the quote exactly.
- **Fraction reversals (`recordRefund` → `reverseProductEntries` / `reverseShippingEntries`):** one row per original, each = original × fraction, rounded to 2 places, with the remainder on the last row so the total equals today's single-row total.
- **Unchanged:**
  - The idempotency key stays `externalReferenceId` (refund id). Several rows share it, and `isRefundAlreadyRecorded` still works.
  - Each row must satisfy `chk_ledger_amounts_add_up` (V57).
  - Brand balance effects stay identical to today: same totals.
- **Tests:** one per path, asserting:
  - the row count equals the number of originals or items,
  - each `reversalOfEntryId` matches its own original,
  - the sums equal the old single-row amounts,
  - a second call with the same refund id adds nothing.
- Existing tests: `LedgerServiceRefundSplitTest`, `LedgerServiceReturnReversalTest`, `LedgerServiceShippingRevenueTest`. Where they assert "one row", the requirement changed; report it.

#### 4.2 Append-only trigger (gap 2)
Migration `V58__ledger_append_only.sql`, PostgreSQL:
- A `BEFORE DELETE` row trigger on `ledger_entries` that raises an exception.
- A `BEFORE UPDATE` row trigger that raises if any column changes **other than** `status` and `moved_to_available`.
  - **Builder:** grep every write to `ledger_entries` (JPQL `UPDATE LedgerEntry` in `LedgerRepository` ~164, any `save()` of an existing entry, native SQL). Add any other column the app legitimately updates to the allowed list, and list them in the report.
  - The new `booking_date` is not in the allowed list.
- `TRUNCATE` is not blocked: row triggers don't fire on it.
  - Test cleanup that does `DELETE FROM ledger_entries` (see `AbstractBusinessIntegrationTest`, `OverviewIntegrationTest`, `MicroCacheIntegrationTest`, `AbstractDiscountIntegrationTest`, `SkuSearchIntegrationTest`) must switch to `TRUNCATE … CASCADE` or the existing cleanup helper.
  - That is a test-infrastructure change, not a weakened assertion.
- **Tests (Testcontainers):** a delete is refused; a change of `total_amount` is refused; a change of `status` is allowed.

#### 4.3 Booking date (gap 3)
Same migration or V59:
- Add `booking_date DATE`.
- Backfill: `(created_at AT TIME ZONE '<server zone>') AT TIME ZONE 'Europe/Berlin'`.
  - **Builder:** `created_at` is a `LocalDateTime` written with `LocalDateTime.now()`. Find out which zone the server and the DB session use (`application.yaml` `hibernate.jdbc.time_zone`, Dockerfile `TZ`, JVM default; production runs in AWS eu-central-1, a container likely UTC).
  - `LedgerFigures` already buckets by Berlin month: reuse its assumption so both agree. State the assumption in the migration comment.
- Then set `NOT NULL`. The backfill must come before the trigger exists, or happen in the same migration before the trigger is created.
- **Entity:** `LedgerEntry.bookingDate` (`LocalDate`), set in `@PrePersist` from `LocalDate.now(ZoneId.of("Europe/Berlin"))`.
- **Out of scope:** switching reports to `booking_date`. A follow-up for the export (gap 4).
- **Test:** a row persisted at 23:30 UTC on 31 Jan gets booking date 1 Feb. Use an injectable `Clock` if `@PrePersist` can't be driven otherwise; reuse an existing `Clock` bean if there is one.

#### 4.4 Chargebacks (gap 5)
**Today:** `PaymentAlertService.detect` saves a `CHARGEBACK` alert and logs "not booked".

**New:** when a **new** CHARGEBACK reversal is detected, also call `ledgerService.recordRefund(order, reversal.amount(), reversal.reference())`. This books the brand's share (product and shipping) as reversal rows at the chargeback fraction of the order total.
- Keep the alert row (the admin still sees it). Change the log line to say it was booked against the brand.
- **Idempotent:** guarded both by the existing alert-exists check and by `recordRefund`'s own refund-id check.
- **Transaction note:** `detect` is deliberately not `@Transactional`. `recordRefund` is `@Transactional` on its own, which is fine.
- **Order:** book the ledger first, then save the alert, so a failure in booking lets Mollie redeliver.
  - **Builder:** confirm that `existsByProviderReference` would otherwise skip the retry.
- **The brand's next payout absorbs it automatically:**
  - `PayoutService` skips brands with a balance ≤ 0, and later sales net against it.
  - The admin dashboard already lists negative balances.
  - Nothing to build there.
- **Not booked:**
  - Mollie's chargeback fee, which stays with Enunas.
  - Chargeback reversals (a bank returning the money): flag only. If Mollie's chargeback object exposes a reversed state, leave a `TODO` and an alert type note; do not build.
- **Tests:**
  - A detected chargeback creates reversal rows whose `brandPayout` sum equals −(the brand's share × fraction).
  - Running `detect` twice books once.
  - An external refund (not a chargeback) still only alerts.

### 5. Vault updates (after code is green)
Follow the vault's `CLAUDE.md` and `12_ISSUES/Issues.md` "How it works". Read `Wiki/CLAUDE.md` before any log entry. Never touch `Raw/`.
- **ISS-0014:** the frontend terms part is done (not committed). It stays open for brand contracts and the tax adviser. Priority medium.
- **ISS-0044:** the warranty notice is on the product page and in checkout (not committed). Open: the legal check and the email. Priority medium.
- **ISS-0026:** same state; the email template is the remaining part.
- **ISS-0025:** priority low. Fields are optional, shown small; competitor check 2026-12-18 (LFDY, PESO and *systemic show none).
- **ISS-0043:** the block was removed on 2026-12-18 (not committed). Resolve it once it is committed and deployed; until then write the state.
- **ISS-0036:** the code now matches the 2026-12-10 deferral (not committed).
- **ISS-0041:** gaps 1, 2, 3 and 5 are built (not committed). Gap 4 is deferred. The chargeback decision of 2026-12-18 is "the brand bears it, taken off the next payout"; also add it to `Enunas.md` decisions **only if the user agrees** (the vault rule: Claude suggests, the user decides).
- **ISS-0040:** fixed in backend `542de71`, pushed. Resolve it if `gh run list` (backend repo) shows the deploy succeeded; otherwise note it.
- **ISS-0050:** priority low, "not needed for the MVP".
- **ISS-0018:** priority low, "later; brands are responsible themselves".
- **ISS-0022:** priority low, "answered by the first sales".
- **ISS-0023:** note the user's statement that the VAT ID check runs in the backend. The open points stay (the `ENUNAS_VAT_ID` secret; German IDs can't be checked at the BZSt). Priority medium.
- **ISS-0035:** decision 2026-12-18: German brands only for the MVP, nothing built. Priority low.
- **ISS-0017, ISS-0024, ISS-0038:** unchanged.
- **`Issues.md`:** update the priorities and areas to match; move resolved notes to `Resolved/` with `resolve` log entries.

## Left to the builder
- Task order and splitting, within: frontend tasks are independent of backend tasks; in the backend, 4.3 before 4.2 (or the same migration, backfill first), and 4.1 before 4.4.
- Exact copy for small UI texts, within the tone above.
- Rounding helper reuse (`LedgerService` has existing helpers: use them).

## Verification
- Frontend:
  - `pnpm run test:run` for the touched tests, then `pnpm run build`.
  - In Chrome (chrome-devtools MCP, isolated context), at 1440px and 375px:
    - the AGB §3,
    - a product page with the warranty link (open the sheet, check the image is sharp and complete),
    - the checkout summary,
    - the vendor wizard reaching step 2 without manufacturer data (if a test brand login is available, see memory `project_test_accounts`; otherwise state that it wasn't driven).
- Backend: full `./mvnw test`, 0 failures. Report the counts.
