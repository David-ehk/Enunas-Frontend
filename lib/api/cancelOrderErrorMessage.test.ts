import { describe, it, expect } from 'vitest';
import { cancelOrderErrorMessage } from './errorCopy';

describe('cancelOrderErrorMessage', () => {
  it('returns refund-failed message when error mentions Mollie', () => {
    const msg = cancelOrderErrorMessage('PAID', 'Mollie refund failed', 400);
    expect(msg).toContain('Erstattung bei Mollie fehlgeschlagen');
    expect(msg).toContain('NICHT storniert');
  });

  it('returns refund-failed message when error mentions refund', () => {
    const msg = cancelOrderErrorMessage('PAID', 'Refund operation failed', 400);
    expect(msg).toContain('Erstattung bei Mollie fehlgeschlagen');
  });

  it('returns backend message verbatim for non-refund 409 errors', () => {
    const msg = cancelOrderErrorMessage('SHIPPED', 'Invalid status transition', 409);
    expect(msg).toBe('Invalid status transition');
  });

  it('returns generic error for empty message', () => {
    const msg = cancelOrderErrorMessage('PENDING', '', 500);
    expect(msg).toBe('Ein Fehler ist aufgetreten.');
  });
});

// The HTTP status decides. The backend answers 400 only when Mollie did not refund, and 409 for everything else.
describe('cancelOrderErrorMessage with the HTTP status', () => {
  const refundFailed = 'Erstattung bei Mollie fehlgeschlagen — die Bestellung wurde NICHT storniert. Bitte erneut versuchen.';

  it('says that the refund failed on 400, whatever the words of the backend are', () => {
    expect(cancelOrderErrorMessage('PAID', 'Refund failed at the payment provider — the order was NOT cancelled. Please retry: timeout', 400)).toBe(refundFailed);
    expect(cancelOrderErrorMessage('PAID', 'Something was rejected', 400)).toBe(refundFailed);
  });

  it.each([
    'Order EN-1 shipped while the refund was in flight. The refund was issued and recorded; the order was NOT cancelled.',
    'Order EN-1 developed an item-level cancellation claim while the refund was in flight. The refund was issued and recorded; the order was NOT cancelled.',
  ])('says on 409 that the refund was issued and not to try again: %s', backend => {
    expect(cancelOrderErrorMessage('PAID', backend, 409)).toBe(
      'Die Erstattung wurde ausgelöst, aber die Bestellung wurde NICHT storniert. Bitte nicht erneut versuchen, sondern die Bestellung prüfen.');
  });

  it.each([
    'Order EN-1 already has a refund — use the return/refund flow instead of cancelling.',
    'Order EN-1 was already cancelled (refund re_1).',
    'Order EN-1 cannot be cancelled — at least one brand has already shipped. Use a return/refund instead.',
  ])('never says on any other 409 that a refund failed or was just issued: %s', backend => {
    expect(cancelOrderErrorMessage('PAID', backend, 409)).toBe(backend);
  });

  it('does not blame Mollie for any other status', () => {
    expect(cancelOrderErrorMessage('PAID', 'No refund permission', 403)).toBe('No refund permission');
    expect(cancelOrderErrorMessage('PAID', '', 500)).toBe('Ein Fehler ist aufgetreten.');
  });
});
