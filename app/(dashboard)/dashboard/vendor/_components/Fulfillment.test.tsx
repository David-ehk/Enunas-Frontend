import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import Fulfillment from './Fulfillment'
import type { ApiOrderItem } from '@/types/api'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const item = (id: string, productName: string, extra: Partial<ApiOrderItem> = {}) =>
  ({ id, productName, quantity: 1, lineTotal: 10, ...extra })

const order = (items: object[]) => ({
  id: '9', orderNumber: 'EN-9', status: 'PAID', createdAt: '2026-12-20T10:00:00Z', total: 20, items,
  shipments: [{ brandId: 7, status: 'AWAITING_SHIPMENT' }],
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

/** Serves the list and the brand; `post` answers every POST. */
function backend(items: object[], post = () => json(order(items))) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') return post()
    return url.includes('/brandpartner/me') ? json({ id: 7 }) : json([order(items)])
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
})
