import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { canUseApplePay, startApplePay, type ApplePayFlow } from './applePay'
import { FetchError } from './api/fetcher'
import type { ApiOrder } from '@/types/api'

class FakeSession {
  static STATUS_SUCCESS = 0
  static STATUS_FAILURE = 1
  static canMakePayments = () => true
  static last: FakeSession

  onvalidatemerchant: (e: { validationURL: string }) => unknown = () => {}
  onpaymentauthorized: (e: { payment: { token: unknown } }) => unknown = () => {}
  oncancel: () => void = () => {}
  begin = vi.fn()
  abort = vi.fn()
  completeMerchantValidation = vi.fn()
  completePayment = vi.fn()

  constructor(public version: number, public request: ApplePayJS.ApplePayPaymentRequest) {
    FakeSession.last = this
  }
}

const UNCLEAR =
  'Wir konnten deine Zahlung nicht bestätigen. Bitte prüfe deine Bestellungen und deine E-Mails, bevor du es erneut versuchst.'

const order: ApiOrder = { id: '7', orderNumber: 'ENU-7', status: 'PAID', currency: 'EUR', items: [], createdAt: '2026-12-01T10:00:00' }

function flow(overrides: Partial<ApplePayFlow> = {}) {
  return {
    amount: 89.9,
    currency: 'EUR',
    validateMerchant: vi.fn(async () => ({ merchantSession: 'abc' })),
    pay: vi.fn(async () => order),
    onSuccess: vi.fn(),
    onFailure: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  }
}

const authorize = () => FakeSession.last.onpaymentauthorized({ payment: { token: { data: 't' } } })

beforeEach(() => vi.stubGlobal('ApplePaySession', FakeSession))
afterEach(() => vi.unstubAllGlobals())

describe('canUseApplePay', () => {
  it('is false without ApplePaySession', () => {
    vi.unstubAllGlobals()
    expect(canUseApplePay()).toBe(false)
  })

  it('is true when the device can pay', () => {
    expect(canUseApplePay()).toBe(true)
  })
})

describe('startApplePay', () => {
  it('opens the sheet with the previewed total, synchronously', () => {
    startApplePay(flow())
    expect(FakeSession.last.request.total).toEqual({ label: 'Enunas', amount: '89.90' })
    expect(FakeSession.last.request.currencyCode).toBe('EUR')
    expect(FakeSession.last.begin).toHaveBeenCalled()
  })

  it('passes the merchant session on unchanged', async () => {
    const f = flow()
    startApplePay(f)
    await FakeSession.last.onvalidatemerchant({ validationURL: 'https://apple.test/v' })
    expect(f.validateMerchant).toHaveBeenCalledWith('https://apple.test/v')
    expect(FakeSession.last.completeMerchantValidation).toHaveBeenCalledWith({ merchantSession: 'abc' })
  })

  it('pays with the stringified token and reports success', async () => {
    const f = flow()
    startApplePay(f)
    await authorize()
    expect(f.pay).toHaveBeenCalledWith('{"data":"t"}')
    expect(FakeSession.last.completePayment).toHaveBeenCalledWith(FakeSession.STATUS_SUCCESS)
    expect(f.onSuccess).toHaveBeenCalledWith(order)
    expect(f.onFailure).not.toHaveBeenCalled()
  })

  it('reports a declined payment as not charged', async () => {
    const declined = new FetchError(
      400,
      'Die Zahlung mit Apple Pay wurde abgelehnt.',
      'declined',
      'PAYMENT_DECLINED',
    )
    const f = flow({ pay: vi.fn(async () => Promise.reject(declined)) })
    startApplePay(f)
    await authorize()
    expect(FakeSession.last.completePayment).toHaveBeenCalledWith(FakeSession.STATUS_FAILURE)
    expect(f.onFailure).toHaveBeenCalledWith({ unclear: false, error: declined })
  })

  it.each([
    ['PAYMENT_UNCLEAR', new FetchError(400, 'x', 'x', 'PAYMENT_UNCLEAR')],
    ['a 5xx', new FetchError(502, 'x')],
    ['a lost network answer', new TypeError('Failed to fetch')],
  ])('treats %s as possibly charged', async (_name, error) => {
    const f = flow({ pay: vi.fn(async () => Promise.reject(error)) })
    startApplePay(f)
    await authorize()
    expect(f.onFailure).toHaveBeenCalledWith({ unclear: true, message: UNCLEAR })
  })

  it('aborts when merchant validation fails', async () => {
    const f = flow({ validateMerchant: vi.fn(async () => Promise.reject(new Error('503'))) })
    startApplePay(f)
    await FakeSession.last.onvalidatemerchant({ validationURL: 'https://apple.test/v' })
    expect(FakeSession.last.abort).toHaveBeenCalled()
    expect(f.onFailure).toHaveBeenCalledWith({
      unclear: false,
      message: 'Apple Pay ist gerade nicht verfügbar. Bitte wähle eine andere Zahlungsart.',
    })
  })

  it('reports unavailability when Safari refuses to open a session', () => {
    vi.stubGlobal('ApplePaySession', class { constructor() { throw new Error('InvalidAccessError') } })
    const f = flow()
    startApplePay(f)
    expect(f.onFailure).toHaveBeenCalledWith(expect.objectContaining({ unclear: false }))
  })

  it('reports a cancelled sheet', () => {
    const f = flow()
    startApplePay(f)
    FakeSession.last.oncancel()
    expect(f.onCancel).toHaveBeenCalled()
  })

  it('ignores a cancel once the order is being placed', async () => {
    let finish: (o: ApiOrder) => void = () => {}
    const f = flow({ pay: vi.fn(() => new Promise<ApiOrder>((resolve) => { finish = resolve })) })
    startApplePay(f)
    const paying = authorize()
    FakeSession.last.oncancel()
    finish(order)
    await paying
    expect(f.onCancel).not.toHaveBeenCalled()
    expect(f.onSuccess).toHaveBeenCalledWith(order)
  })
})
