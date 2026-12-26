import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import Fulfillment from './Fulfillment'
import type { ApiOrderItem } from '@/types/api'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

const item = (id: string, productName: string, extra: Partial<ApiOrderItem> = {}) =>
  ({ id, productName, quantity: 1, lineTotal: 10, ...extra })

const order = (items: object[], extra: object = {}) => ({
  id: '9', orderNumber: 'EN-9', status: 'PAID', createdAt: '2026-12-20T10:00:00Z', total: 20, items,
  shipments: [{ brandId: 7, status: 'AWAITING_SHIPMENT' }], ...extra,
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

/** Serves the list and the brand; `post` answers every POST. */
function backend(items: object[], post: () => Response | Promise<Response> = () => json(order(items)), extra: object = {}) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') return post()
    return url.includes('/brandpartner/me') ? json({ id: 7 }) : json([order(items, extra)])
  })
  vi.stubGlobal('fetch', fetch)
  const posts = () => fetch.mock.calls.filter(([, init]) => init?.method === 'POST')
  const loads = () => fetch.mock.calls.filter(([url]) => url.includes('/brand/orders?'))
  return { posts, loads }
}

const button = (name: string) => screen.getByRole('button', { name })

function shipWithTracking() {
  fireEvent.change(screen.getByPlaceholderText(/1Z999/), { target: { value: 'T123' } })
  fireEvent.click(button('Versand bestätigen'))
}

describe('a withdrawal in the brand portal', () => {
  const open = [item('1', 'Mantel', { withdrawn: true }), item('2', 'Schal')]

  it('shows both answers instead of "Versenden" while items are open', async () => {
    backend(open)
    render(<Fulfillment />)
    expect(await screen.findByRole('button', { name: 'Nicht versendet' })).toBeTruthy()
    expect(button('Schon versendet')).toBeTruthy()
    expect(screen.getByText('Storniert (Widerruf)')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Versenden' })).toBeNull()
  })

  it('"Nicht versendet" calls nothing before the confirmation and once after it', async () => {
    const answered = order([item('1', 'Mantel', { withdrawn: true, notShippedConfirmed: true }), item('2', 'Schal')])
    const { posts } = backend(open, () => json(answered))
    render(<Fulfillment />)
    fireEvent.click(await screen.findByRole('button', { name: 'Nicht versendet' }))
    expect(screen.getByText(/Danach kannst du sie nicht mehr versenden\./)).toBeTruthy()
    expect(posts()).toHaveLength(0)

    fireEvent.click(button('Nicht versendet bestätigen'))
    expect(await screen.findByText('Danke, wir kümmern uns um die Erstattung.')).toBeTruthy()
    expect(posts()).toHaveLength(1)
    expect(posts()[0][0]).toContain('/brand/orders/9/withdrawal/not-shipped')
    expect(posts()[0][1]?.body).toBeUndefined()
    expect(button('Versenden')).toBeTruthy()
  })

  it('"Schon versendet" ships with withdrawnItemsShipped true and lists the withdrawn item', async () => {
    const { posts } = backend(open)
    render(<Fulfillment />)
    fireEvent.click(await screen.findByRole('button', { name: 'Schon versendet' }))
    expect(screen.getByText(/Mantel\s+× 1/)).toBeTruthy()
    shipWithTracking()
    await screen.findByText('Versand erfolgreich bestätigt!')
    expect(JSON.parse(String(posts()[0][1]?.body))).toEqual({ carrier: 'DHL', trackingNumber: 'T123', withdrawnItemsShipped: true })
  })

  it('a normal shipment sends no withdrawnItemsShipped and leaves confirmed items out of the parcel', async () => {
    const { posts } = backend([item('1', 'Mantel', { withdrawn: true, notShippedConfirmed: true }), item('2', 'Schal')])
    render(<Fulfillment />)
    fireEvent.click(await screen.findByRole('button', { name: 'Versenden' }))
    expect(screen.getByText(/Schal\s+× 1/)).toBeTruthy()
    expect(screen.queryByText(/Mantel\s+× 1/)).toBeNull()
    shipWithTracking()
    await screen.findByText('Versand erfolgreich bestätigt!')
    expect(JSON.parse(String(posts()[0][1]?.body))).toEqual({ carrier: 'DHL', trackingNumber: 'T123' })
  })

  it.each([
    ['Nicht versendet', () => fireEvent.click(button('Nicht versendet bestätigen')), 'Nicht versendet bestätigen'],
    ['Schon versendet', shipWithTracking, 'Versand bestätigen'],
  ])('closes the "%s" dialog after a 409, shows the message as an error and reloads', async (answer, confirm, submit) => {
    const { loads } = backend(open, () => json({ message: 'Kein offener Widerruf.' }, 409))
    render(<Fulfillment />)
    fireEvent.click(await screen.findByRole('button', { name: answer }))
    confirm()
    expect((await screen.findByRole('alert')).textContent).toContain('Kein offener Widerruf.')
    expect(screen.queryByRole('button', { name: submit })).toBeNull()
    await vi.waitFor(() => expect(loads()).toHaveLength(2))
  })

  it('keeps the dialog open for any other error', async () => {
    const { loads } = backend(open, () => json({ message: 'Ungültig.' }, 400))
    render(<Fulfillment />)
    fireEvent.click(await screen.findByRole('button', { name: 'Nicht versendet' }))
    fireEvent.click(button('Nicht versendet bestätigen'))
    expect(await screen.findByText('Ungültig.')).toBeTruthy()
    expect(button('Nicht versendet bestätigen')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(loads()).toHaveLength(1)
  })

  it('"Schon versendet" lists every parcel item and marks the withdrawn ones', async () => {
    backend([
      item('1', 'Mantel', { withdrawn: true }), item('2', 'Schal'),
      item('3', 'Hut'), item('4', 'Gürtel', { withdrawn: true }),
    ])
    render(<Fulfillment />)
    fireEvent.click(await screen.findByRole('button', { name: 'Schon versendet' }))
    for (const name of ['Mantel', 'Schal', 'Hut', 'Gürtel']) {
      expect(screen.getByText(new RegExp(`${name}\\s+× 1`))).toBeTruthy()
    }
    expect(screen.queryByText(/weitere Artikel/)).toBeNull()
    // one badge in the row, one per withdrawn item in the dialog
    expect(screen.getAllByText('Storniert (Widerruf)')).toHaveLength(3)
  })

  it.each([
    ['Storniert, Erstattung läuft', {}],
    ['Storniert, erstattet', { cancellationState: 'CANCELLED' as const }],
  ])('shows "%s" in the collapsed row once nothing is left to ship', async (label, state) => {
    backend([item('1', 'Mantel', { withdrawn: true, notShippedConfirmed: true, ...state })])
    render(<Fulfillment />)
    expect(await screen.findByText(label)).toBeTruthy()
  })

  it('says that the return arrived once the brand has received it', async () => {
    backend([item('1', 'Mantel', { withdrawn: true })], undefined, {
      status: 'RETURN_RECEIVED', shipments: [{ brandId: 7, status: 'SHIPPED' }],
      returns: [{ id: 1, status: 'RECEIVED', orderItemIds: [1] }],
    })
    render(<Fulfillment />)
    const row = (await screen.findByText('EN-9')).closest('tr')!
    fireEvent.click([...row.querySelectorAll('button')].at(-1)!)
    expect(screen.getByText('Rücksendung erhalten')).toBeTruthy()
    expect(screen.queryByText('Versendet, Rücksendung erwartet')).toBeNull()
  })

  it('keeps the "Nicht versendet" dialog open while saving, so a failure stays visible', async () => {
    let answer!: (response: Response) => void
    backend(open, () => new Promise<Response>(resolve => { answer = resolve }))
    render(<Fulfillment />)
    fireEvent.click(await screen.findByRole('button', { name: 'Nicht versendet' }))
    fireEvent.click(button('Nicht versendet bestätigen'))
    fireEvent.click(button('Abbrechen'))
    expect(screen.getByText('Wird gespeichert…')).toBeTruthy()

    answer(json({ message: 'Ungültig.' }, 400))
    expect(await screen.findByText('Ungültig.')).toBeTruthy()
    fireEvent.click(button('Abbrechen'))
    expect(screen.queryByText('Ungültig.')).toBeNull()
  })
})

describe('"Problem melden"', () => {
  const shipped = { status: 'SHIPPED', shipments: [{ brandId: 7, status: 'SHIPPED' }] }

  it.each([
    ['is offered while something can be shipped', [item('1', 'Mantel')], {}, true],
    ['is offered while a withdrawal is unanswered', [item('1', 'Mantel', { withdrawn: true })], {}, true],
    ['is hidden when every item was confirmed as not shipped', [item('1', 'Mantel', { withdrawn: true, notShippedConfirmed: true })], {}, false],
    ['is hidden once the brand has shipped', [item('1', 'Mantel')], shipped, false],
  ])('%s', async (_, items, extra, offered) => {
    backend(items, undefined, extra)
    render(<Fulfillment />)
    await screen.findByText('EN-9')
    expect(screen.queryAllByTitle('Problem melden')).toHaveLength(offered ? 1 : 0)
  })
})

async function reportProblem() {
  fireEvent.click(await screen.findByTitle('Problem melden'))
  fireEvent.change(screen.getByPlaceholderText(/Paket wurde/), { target: { value: 'Adresse falsch' } })
  fireEvent.click(screen.getAllByRole('button', { name: 'Problem melden' }).at(-1)!) // the first one is the row icon
}

describe('a dialog that is saving', () => {
  async function ship() {
    fireEvent.click(await screen.findByRole('button', { name: 'Versenden' }))
    shipWithTracking()
  }

  /** Every way out of the dialog: "Abbrechen", the X and the backdrop. */
  const exits: [string, () => Element][] = [
    ['Abbrechen', () => button('Abbrechen')],
    ['X', () => button('Abbrechen').closest('.fixed')!.querySelector('button')!],
    ['backdrop', () => button('Abbrechen').closest('.fixed')!.firstElementChild!],
  ]

  it.each([
    ['ship', ship, 'Wird versendet…'],
    ['problem', reportProblem, 'Wird gemeldet…'],
  ])('the %s dialog cannot be closed, so a failure stays visible', async (_, start, busy) => {
    let answer!: (response: Response) => void
    backend([item('1', 'Mantel')], () => new Promise<Response>(resolve => { answer = resolve }))
    render(<Fulfillment />)
    await start()
    for (const [name, exit] of exits) {
      fireEvent.click(exit())
      expect(screen.queryByText(busy), name).toBeTruthy()
    }

    answer(json({ message: 'Ungültig.' }, 400))
    expect(await screen.findByText('Ungültig.')).toBeTruthy()
    fireEvent.click(button('Abbrechen'))
    expect(screen.queryByText('Ungültig.')).toBeNull()
  })
})

describe('messages and dialogs of two actions in a row', () => {
  const open = [item('1', 'Mantel', { withdrawn: true })]

  it('shows the second message for its full time', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const post = vi.fn(() => json({ message: 'Kein offener Widerruf.' }, 409)).mockReturnValueOnce(json(order(open)))
    backend(open, post)
    render(<Fulfillment />)
    await reportProblem()
    await screen.findByText(/Problem wurde gemeldet/)
    await act(() => vi.advanceTimersByTimeAsync(2000))

    fireEvent.click(button('Nicht versendet'))
    fireEvent.click(button('Nicht versendet bestätigen'))
    await screen.findByRole('alert')
    await act(() => vi.advanceTimersByTimeAsync(2000)) // the first message's 3 s are over
    expect(screen.getByRole('alert').textContent).toContain('Kein offener Widerruf.')
    await act(() => vi.advanceTimersByTimeAsync(4100))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('a late answer does not close the dialog that was opened meanwhile', async () => {
    let answer!: (response: Response) => void
    backend(open, () => new Promise<Response>(resolve => { answer = resolve }))
    render(<Fulfillment />)
    await reportProblem()
    fireEvent.click(button('Schon versendet')) // reachable by keyboard behind the saving dialog
    answer(json(order(open)))
    await screen.findByText(/Problem wurde gemeldet/)
    expect(button('Versand bestätigen')).toBeTruthy()
  })
})

describe('a dialog replaced by the same dialog for another order', () => {
  /** Two orders with the same items, EN-9 and EN-10. `answer` settles the pending POST. */
  function twoOrders(items: object[]) {
    let answer!: (response: Response) => void
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return new Promise<Response>(resolve => { answer = resolve })
      return url.includes('/brandpartner/me')
        ? json({ id: 7 })
        : json([order(items), order(items, { id: '10', orderNumber: 'EN-10' })])
    }))
    render(<Fulfillment />)
    return { answer: (response: Response) => answer(response) }
  }

  /** The row button of an order; behind a saving dialog it is still reachable by keyboard. */
  const rowButton = async (orderNumber: string, name: string) =>
    within((await screen.findByText(orderNumber)).closest('tr')!).getByRole('button', { name })

  const dialogText = () => button('Abbrechen').closest('.fixed')!.textContent

  it.each([
    ['Versenden', shipWithTracking, /1Z999/, 'Versand erfolgreich bestätigt!'],
    ['Problem melden', () => {
      fireEvent.change(screen.getByPlaceholderText(/Paket wurde/), { target: { value: 'Adresse falsch' } })
      fireEvent.click(screen.getAllByRole('button', { name: 'Problem melden' }).at(-1)!)
    }, /Paket wurde/, /Problem wurde gemeldet/],
  ])('"%s" does not carry the typed text over', async (action, fillAndSubmit, field, saved) => {
    const { answer } = twoOrders([item('1', 'Mantel')])
    fireEvent.click(await rowButton('EN-9', action))
    fillAndSubmit()
    fireEvent.click(await rowButton('EN-10', action))
    answer(json(order([item('1', 'Mantel')])))
    await screen.findByText(saved)

    expect(dialogText()).toContain('EN-10')
    expect(screen.getByPlaceholderText<HTMLInputElement>(field).value).toBe('')
  })

  it('"Nicht versendet" is neither locked by the other order nor shows its error', async () => {
    const { answer } = twoOrders([item('1', 'Mantel', { withdrawn: true })])
    fireEvent.click(await rowButton('EN-9', 'Nicht versendet'))
    fireEvent.click(button('Nicht versendet bestätigen'))
    fireEvent.click(await rowButton('EN-10', 'Nicht versendet'))
    expect(dialogText()).toContain('EN-10')
    expect(dialogText()).not.toContain('Wird gespeichert…')

    await act(async () => { answer(json({ message: 'Ungültig.' }, 400)); await new Promise(r => setTimeout(r, 50)) })
    expect(screen.queryByText('Ungültig.')).toBeNull()
  })
})

describe('a paid order that was cancelled later', () => {
  it('stays in the list, newest orders first, with nothing left to do', async () => {
    const { loads } = backend([item('1', 'Mantel', { withdrawn: true }), item('2', 'Schal')], undefined, { status: 'CANCELLED' })
    render(<Fulfillment />)
    expect(await screen.findByText('EN-9')).toBeTruthy()
    expect(loads()[0][0]).toContain('sort=createdAt,desc')
    for (const name of [/Versenden/, /versendet/i, /Problem/]) expect(screen.queryByRole('button', { name })).toBeNull()
  })
})

describe('opened from a task on the overview', () => {
  it('shows only that order', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.includes('/brandpartner/me')
      ? json({ id: 7 })
      : json([order([item('1', 'Mantel')]), order([item('2', 'Schal')], { id: '10', orderNumber: 'EN-10' }), order([item('3', 'Hut')], { id: '100', orderNumber: 'EN-100' })])))
    render(<Fulfillment initialSearch="EN-10" />)
    expect(await screen.findByText('EN-10')).toBeTruthy()
    expect(screen.queryByText('EN-9')).toBeNull()
    expect(screen.queryByText('EN-100')).toBeNull()
  })
})

describe('an order with a reported shipping problem', () => {
  const problem = { status: 'SHIPPING_PROBLEM', shipments: [{ brandId: 7, status: 'PROBLEM' }] }
  const note = /^Problem gemeldet\./

  it('stays in "Versandbereit" and its counter, says so and can be shipped', async () => {
    const { posts } = backend([item('1', 'Mantel')], undefined, problem)
    render(<Fulfillment />)
    expect(await screen.findByText('1 Bestellung wartet auf Versand')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /wartet auf Versand/ }))
    expect(screen.getByText('EN-9')).toBeTruthy()
    expect(screen.getByText(note)).toBeTruthy()
    fireEvent.click(button('Versenden'))
    shipWithTracking()
    await screen.findByText('Versand erfolgreich bestätigt!')
    expect(posts()[0][0]).toContain('/brand/orders/9/ship')
  })

  it('shows the note right after the report, without a reload', async () => {
    const { loads } = backend([item('1', 'Mantel')], () => json(order([item('1', 'Mantel')], problem)))
    render(<Fulfillment />)
    await screen.findByText('EN-9')
    expect(screen.queryByText(note)).toBeNull()
    await reportProblem()
    expect(await screen.findByText(note)).toBeTruthy()
    expect(loads()).toHaveLength(1)
  })

  it('has no note and no "Versenden" once it was cancelled', async () => {
    backend([item('1', 'Mantel')], undefined, { ...problem, status: 'CANCELLED' })
    render(<Fulfillment />)
    await screen.findByText('EN-9')
    expect(screen.queryByText(note)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Versenden' })).toBeNull()
  })
})
