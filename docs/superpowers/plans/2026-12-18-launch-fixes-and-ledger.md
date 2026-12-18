# Launch Fixes and Ledger Hardening: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- The shop shows the EU warranty notice.
- Products no longer need manufacturer data.
- The ledger gets per-item reversals, append-only rows, a Berlin booking date and chargeback booking.

**Architecture:** two repos, changed independently.
- Frontend tasks (1–2) touch `C:\dev\enunas`.
- Backend tasks (3–7) touch `C:\Users\david\OneDrive\Desktop\EnunasBackend\backend`.
- Ledger tasks run in order 4 → 5 → 6 → 7: the trigger needs the backfilled column, and chargebacks reuse the per-item reversal.

**Tech Stack:**
- Frontend: Next.js 16, TypeScript, Tailwind v4, vitest with @testing-library/react.
- Backend: Spring Boot, JPA, Flyway on PostgreSQL, JUnit with Testcontainers (Docker is running).

**Spec:** `C:\dev\enunas\docs\superpowers\specs\2026-12-18-launch-fixes-and-ledger-design.md`. Its "Decisions from the grilling round" section overrides the rest of the spec.

## Global Constraints
- **No commits and no pushes** during the tasks. The controller makes local commits at the end; nobody pushes, because a backend push deploys to production.
- **Test first:** write the test, run it, see it fail, implement, run it, see it pass. The report shows both outputs.
- **Replacing old tests** is allowed only for three groups:
  - the warranty "hidden in production" tests,
  - the "missing manufacturer data is refused" tests,
  - the ledger tests that expect one reversal row per brand.

  Name every replaced assertion in the report. Any other failing test means stop and report.
- **Frontend:**
  - Follow `C:\dev\enunas\CLAUDE.md`: Enunas colours, League Spartan and Cormorant, `ease-out-expo`, `next/image`, `cn()`.
  - `pnpm run build` must pass at the end of each frontend task.
  - Change only what the task names (Hard Constraint 1).
- **Backend:**
  - Read `CLAUDE.md` and `backend/CLAUDE.md` first.
  - Use the `ponytail` style: the shortest, most reused diff that passes the test, with no new dependencies.
  - Each task ends with a green `./mvnw test` in `backend/`.
- **New Flyway migrations:**
  - `V58__ledger_booking_date.sql`
  - `V59__ledger_append_only.sql`
  - `V60__payment_alert_booking_note.sql`
- **Fixed texts:**
  - Warranty alt text: "Gesetzliche Gewährleistung – harmonisierte Mitteilung der EU".
  - Alert note when the order already had refunds: "nicht gebucht – Bestellung hat bereits Erstattungen, manuell prüfen".
  - Alert note when booking failed: "nicht gebucht – manuell prüfen: <reason>".
- Chargebacks: the brand bears the amount; Enunas bears Mollie's fee (not booked).

## Review Focus
1. **Fraction reversal rounding.** Three items and a fraction of 1/3 must give per-item rows whose sums equal the old single-row total to the cent. Test in Task 6.
2. **Releasing balances under the trigger.** `releasePendingBalances` / `markAsAvailable` must keep working once `V59` exists. Test in Task 5.
3. **Chargeback above the order total** (Mollie amount > `order.getTotal()`). The fraction is capped at 1, so the brand is never debited more than it earned. Test in Task 7.
4. **A redelivered webhook after the split.** Repeating a refund id adds no rows on any reversal path. Test in Task 6, and for chargebacks in Task 7.
5. **Warranty panel on a 375px screen.** The official image stays complete and readable: full panel width, no cropping. Checked in Chrome in Task 1.

---

### Task 1: Warranty notice on the product page and in checkout (frontend)

**Files:**
- Modify (rewrite): `components/legal/WarrantyNotice.tsx`
- Test (exists, currently red): `components/legal/WarrantyNotice.test.tsx`
- Delete: `lib/warrantyNotice.ts`, `lib/warrantyNotice.test.ts` (a replaced test group: report it)
- Modify: `app/(root)/bekleidung/[brand]/[slug]/components/ProductDetails.tsx` (under `{priceNote}` at ~570 and ~585)
- Modify: `app/(root)/checkout/page.tsx` (the order summary near "Gesamt" ~665; check whether a second, mobile summary exists near the second "Jetzt kaufen" ~710 and place it once per visible summary)
- Asset (exists): `public/assets/legal/gesetzliche-gewaehrleistung.jpg`, 1219×1668. Use it unchanged.

**Interfaces:**
- Produces: `export default function WarrantyNotice(): JSX.Element`, no props.

- [ ] **Step 1:** Run `pnpm run test:run components/legal/WarrantyNotice.test.tsx`. Expected: FAIL, the button "gesetzliche gewährleistung" is not found.
- [ ] **Step 2:** Implement `WarrantyNotice`:
  - A `Sheet` from `@/components/ui/sheet`.
  - The `SheetTrigger` is a button with the text "Gesetzliche Gewährleistung: mindestens 2 Jahre". Copy the trigger class string of "Herstellerangaben anzeigen" in `ProductDetails.tsx` (~735), with the font size at 11px.
  - `SheetContent` holds the `SheetTitle` "Gesetzliche Gewährleistung" and a `next/image` of the asset: width 1219, height 1668, the fixed alt text, `className="w-full h-auto"`, `sizes="(max-width: 768px) 100vw, 480px"`.
  - If `next/image` breaks in jsdom, mock it the way existing component tests in the repo do. Keep the assertions as they are.
- [ ] **Step 3:** Run the test again. Expected: PASS.
- [ ] **Step 4:** Delete `lib/warrantyNotice.ts` and its test. Grep that nothing imports them.
- [ ] **Step 5:** Render `<WarrantyNotice />` centred under the price note in both price branches of `ProductDetails.tsx`, and once in the checkout summary.
- [ ] **Step 6:** Run `pnpm run test:run` on the touched test files, then `pnpm run build`. Expected: both green.
- [ ] **Step 7:** Check visually with the chrome-devtools MCP (`new_page` with an isolatedContext), at 1440px and at 375px:
  - a product page on `localhost:3000`: open the panel; the image must be complete and sharp,
  - `/checkout`.

  Start the dev server only if it isn't running, and stop only a server you started yourself. If the browser is locked, say so in the report.

### Task 2: Manufacturer data optional in the vendor dashboard (frontend)

**Files:**
- Modify: `app/(dashboard)/dashboard/vendor/_components/products/CreateWizard.tsx` (the gate at ~227, the notice at ~508)
- Modify: `app/(dashboard)/dashboard/vendor/page.tsx` (~121–131)
- Modify: `lib/productSafetyForm.ts` (only wording that says creation is blocked, e.g. `SAFETY_BANNER`)
- Test: the existing test of `lib/productSafetyForm` or the wizard step validation if there is one (grep for `safetyDefaultsStatus` in `*.test.*`), else `lib/productSafetyForm.test.ts`

**Interfaces:** none shared.

- [ ] **Step 1:** Write the failing test. If the step-1 validation can be extracted, extract it as a pure function `canLeaveBasicsStep(brandDefaults: SafetyDefaultsStatus | 'loading', otherMaker: boolean): boolean` in `lib/productSafetyForm.ts`. Test that `canLeaveBasicsStep('missing', false)` returns `true`. If the gate also checks other fields, keep those checks and only drop the manufacturer condition.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Change the code:
  - Remove the manufacturer condition at ~227.
  - The notice at ~508 says the data is optional and shown small on the product page.
  - In the banner in `vendor/page.tsx`:
    - title "Herstellerangaben (optional)",
    - text "Sie erscheinen klein auf der Produktseite. Du trägst sie nur einmal ein.",
    - keep the "Jetzt eintragen" button,
    - replace the amber colours with `bg-enunas-off-white border-enunas-gray-light text-enunas-gray-dark`.
  - Keep the server-error mapping at ~300.
- [ ] **Step 4:** Run the tests and `pnpm run build`. Expected: green.

### Task 3: Remove the product safety block (backend)

**Files:**
- Modify: `src/main/java/com/enunas/backend/product/ProductService.java` (:84 `requireCompleteSafety`; :227/:236 `safetyGuard`)
- Modify: `src/main/java/com/enunas/backend/admin/AdminService.java` (:163 `safetyGuard` and its `.run()`; :194 `requireCompleteSafety`)
- Modify: `src/main/java/com/enunas/backend/product/Product.java` (remove `requireCompleteSafety`, `safetyGuard` and `rejectIfMissing` if they are unused; keep `missingSafetyFields` if anything still calls it)
- Test: `src/test/java/com/enunas/backend/product/integration/ProductSafetyIntegrationTest.java` and `src/test/java/com/enunas/backend/admin/integration/AdminProductSafetyIntegrationTest.java` (a replaced test group)

- [ ] **Step 1:** Write the new tests:
  - `brandCreatesProductWithoutManufacturerData_succeeds`: a brand with no manufacturer fields creates a product and gets 2xx.
  - `brandActivatesProductWithoutManufacturerData_succeeds`.
  - `adminActivatesProductWithoutManufacturerData_succeeds`.
- [ ] **Step 2:** Run `./mvnw test -Dtest='ProductSafetyIntegrationTest,AdminProductSafetyIntegrationTest'`. Expected: the new tests FAIL with "Produktsicherheitsangaben unvollständig".
- [ ] **Step 3:** Remove the calls, then any helpers left unused. Delete the old rejection assertions and name them in the report.
- [ ] **Step 4:** Run the full `./mvnw test`. Expected: 0 failures. `ProductSizeChartIntegrationTest` must be green too.

### Task 4: Ledger booking date (backend)

**Files:**
- Create: `src/main/resources/db/migration/V58__ledger_booking_date.sql`
- Modify: `src/main/java/com/enunas/backend/ledger/LedgerEntry.java`
- Modify: `src/main/java/com/enunas/backend/ledger/LedgerService.java` (the places that build entries)
- Test: `src/test/java/com/enunas/backend/ledger/LedgerBookingDateTest.java`

**Interfaces:**
- Produces: the column `ledger_entries.booking_date DATE NOT NULL`, and the field `LocalDate bookingDate` on `LedgerEntry` (builder field `bookingDate`).
- Consumes: the `Clock` bean from `config/ApplicationConfiguration.java:57`.

- [ ] **Step 1:** Write the failing tests:
  - `paymentEntryAt2330UtcOn31JanIsBookedOn1Feb`: with a fixed `Clock` at `2027-01-31T23:30:00Z`, an `ORDER_PAYMENT` row gets `bookingDate == 2027-02-01`.
  - `migrationBackfillsBookingDateFromCreatedAtAsUtc`: a row inserted with `created_at = '2026-06-30 22:30:00'` before V58 ends up with `booking_date = 2026-07-01`. A Flyway target or a direct SQL assertion is fine; choose whichever the existing migration tests use.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Write the migration:
  - `ADD COLUMN booking_date DATE`;
  - `UPDATE ledger_entries SET booking_date = ((created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Berlin')::date`;
  - `ALTER COLUMN booking_date SET NOT NULL`;
  - a comment saying `created_at` is treated as UTC, like `business/report/LedgerFigures`.
- [ ] **Step 4:** Set the date in code:
  - `LedgerService` sets `bookingDate(LocalDate.now(clock.withZone(ZoneId.of("Europe/Berlin"))))` on every entry it builds. Use one private helper in place of copies at each spot.
  - `@PrePersist` falls back to `LocalDate.now(ZoneId.of("Europe/Berlin"))` when the date is null.
- [ ] **Step 5:** Run the full `./mvnw test`. Expected: 0 failures.

### Task 5: Append-only ledger trigger (backend)

**Files:**
- Create: `src/main/resources/db/migration/V59__ledger_append_only.sql`
- Modify the test cleanup that uses `DELETE FROM ledger_entries` in: `business/AbstractBusinessIntegrationTest.java`, `business/report/OverviewIntegrationTest.java`, `config/MicroCacheIntegrationTest.java`, `discount/integration/AbstractDiscountIntegrationTest.java`, `product/integration/SkuSearchIntegrationTest.java` (all under `src/test/java/com/enunas/backend/`). Switch them to `TRUNCATE ledger_entries CASCADE` (or the existing cleanup helper, if it truncates). This changes test infrastructure, not assertions.
- Test: `src/test/java/com/enunas/backend/ledger/LedgerAppendOnlyTest.java`

**Interfaces:** consumes `booking_date` from Task 4.

- [ ] **Step 1:** Write the failing tests:
  - `deletingALedgerRowIsRefused`: a `DataAccessException` is thrown.
  - `changingTotalAmountIsRefused`.
  - `changingBookingDateIsRefused`.
  - `changingStatusAndMovedToAvailableIsAllowed`.
  - `releasePendingBalancesStillWorks`: an eligible `PENDING_RELEASE` row becomes `AVAILABLE`.
- [ ] **Step 2:** Run them. Expected: the refusal tests FAIL.
- [ ] **Step 3:** Grep every write to `ledger_entries`: JPQL `UPDATE LedgerEntry`, native SQL, and `save()` on an existing entry. The builder check found only `markAsAvailable` (`status`, `moved_to_available`). Report what you find.
- [ ] **Step 4:** Write the migration as one PL/pgSQL function with two triggers:
  - `BEFORE DELETE ... FOR EACH ROW`: raise an exception.
  - `BEFORE UPDATE ... FOR EACH ROW`: raise if any column other than `status` and `moved_to_available` differs. Compare `(OLD.*)` with `(NEW.*)` field by field or by listing the columns; list them explicitly, so a new column is protected by default only if you add it.
  - The exception message: `ledger_entries ist append-only: Korrektur als neue Zeile buchen`.
- [ ] **Step 5:** Switch the test cleanups to truncation, then run the full `./mvnw test`. Expected: 0 failures.

### Task 6: One reversal row per original (backend)

**Files:**
- Modify: `src/main/java/com/enunas/backend/ledger/LedgerService.java`:
  - `recordReturnReversal` ~218,
  - `recordItemCancellationReversal` ~252,
  - `reverseProductEntries` ~330–355,
  - `reverseShippingEntries` ~360–385,
  - the shared `saveReversal`.
- Test: the existing `LedgerServiceReturnReversalTest`, `LedgerServiceRefundSplitTest`, `LedgerServiceShippingRevenueTest` (a replaced group where they expect one row), plus new cases in the same files.

**Interfaces:**
- Produces: every `REFUND_REVERSAL` row has `reversalOfEntryId` equal to the id of the original row with the same `orderItemId` (product) or of the shipping original it reverses. Rows of one reversal share `externalReferenceId`.
- Consumes: `RefundQuote.Line(orderItemId, units, customerAmount, commissionNet, commissionVat, brandPayout)`, which already holds the per-line split.

- [ ] **Step 1:** Write the failing tests:
  - Return with a two-line quote: 2 product rows; each `reversalOfEntryId` is its own item's original; each row's amounts equal its `Line`.
  - Cancelling 2 items: 2 rows, each with its item's own amounts and original.
  - `recordRefund` at fraction 1/3 over 3 items of 10.00: 3 rows. Each amount is 1/3 rounded to 2 places, and the last row takes the remainder, so the sum equals the old single-row total.
  - Shipping reversal with 2 shipping originals: 2 rows, each linked to its own original.
  - The same refund id twice: the row count is unchanged after the second call (every path).
  - Every new row satisfies `total_amount = commission_net + commission_vat + brand_payout` (V57).
- [ ] **Step 2:** Run them. Expected: FAIL; today one row points to `originals.get(0)`.
- [ ] **Step 3:** Loop over originals or lines and write one reversal each. Reuse the existing rounding helpers (`fractionOf`, `nz` and others). Keep the idempotency checks before the loop. Update old tests that assert exactly one row, and report them.
- [ ] **Step 4:** Run the full `./mvnw test`. Expected: 0 failures, including `ReconciliationService*` and `DriftAlertJobTest` (balances unchanged).

### Task 7: Book chargebacks against the brand (backend)

**Files:**
- Create: `src/main/resources/db/migration/V60__payment_alert_booking_note.sql`: `ALTER TABLE payment_alerts ADD COLUMN booking_note VARCHAR(500)`. Check the real table name in `PaymentAlert.java`.
- Modify:
  - `src/main/java/com/enunas/backend/payment/alert/PaymentAlert.java`: add `bookingNote`.
  - `PaymentAlertDto.java`: expose `bookingNote`.
  - `PaymentAlertService.java`: inject `LedgerService`, `LedgerRepository`, `EmailService`, the `admin.email` value, and the brand economics repository used by `PayoutService` (`eco.getPayoutBalance()`, ~line 77).
- Test: `src/test/java/com/enunas/backend/payment/alert/PaymentAlertChargebackTest.java`

**Interfaces:**
- Consumes:
  - `LedgerService.recordRefund(Order, BigDecimal, String)`, which writes per-item rows after Task 6.
  - `LedgerRepository.existsByOrderIdAndEntryType(Long, LedgerEntryType)`.
  - `EmailService.sendPlainTextEmail(String to, String subject, String body)`.

- [ ] **Step 1:** Write the failing tests:
  - `newChargebackOnCleanOrderIsBookedAgainstBrand`: `REFUND_REVERSAL` rows with `externalReferenceId` equal to the chargeback id exist; the brand's `brandPayout` sum equals −(the brand's payout × amount/total); the alert is saved with `bookingNote` "gebucht gegen Brand".
  - `chargebackOnOrderWithEarlierRefundIsOnlyFlagged`: the order already has a `REFUND_REVERSAL`, so no new rows are written and the alert note is the fixed "Bestellung hat bereits Erstattungen" text.
  - `chargebackBookingFailureStillSavesAlert`: `recordRefund` throws, `detect` returns normally, and the alert is saved with "nicht gebucht – manuell prüfen: " plus the message.
  - `chargebackAboveOrderTotalIsCappedAtFullOrder`: amount = total + 5, and the debit equals the full order.
  - `detectTwiceBooksOnce`.
  - `chargebackLeavingNegativeBalanceEmailsAdmin`: the email is sent once, subject "Enunas: Chargeback – Brand-Guthaben negativ". No email when the balance stays ≥ 0.
  - `externalRefundStillOnlyAlerts`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement it in `detect`, for a new `CHARGEBACK` only:
  1. If `existsByOrderIdAndEntryType(orderId, REFUND_REVERSAL)`, set the note to the fixed "already refunded" text.
  2. Otherwise, in a `try`:
     - call `recordRefund(order, min(amount, order.getTotal()), reference)`,
     - set the note to "gebucht gegen Brand",
     - for each brand on the order whose `payoutBalance < 0`, email the admin.
  3. `catch (RuntimeException e)`: set the note to "nicht gebucht – manuell prüfen: " + `e.getMessage()`.
  4. Save the alert with the note.

  Change the log line to say whether it was booked. External refunds stay as they are.
- [ ] **Step 4:** Run the full `./mvnw test`. Expected: 0 failures.

### Task 8: Final review, vault, local commits (controller, not a subagent)
- [ ] Opus whole-change review of both repos against the spec.
- [ ] Update the vault as in spec section 5, plus the grilling decisions:
  - `Enunas.md` decision on chargebacks,
  - resolve ISS-0040 if the deploy of `542de71` is confirmed (`gh run list` via PowerShell),
  - ISS-0043: leave it open as "removed, not committed/deployed" until it is pushed.
- [ ] Local commits:
  - frontend: AGB, warranty, vendor dashboard, spec and plan,
  - backend: one commit per task.

  Use the attribution lines. **No push.**
- [ ] Give the user the pre-push SQL check:
  - `SELECT count(*) FROM ledger_entries WHERE commission_net IS NOT NULL AND total_amount <> commission_net + COALESCE(commission_vat,0) + brand_payout;` must be 0,
  - and a note that V58 backfills `booking_date` before `NOT NULL`.
