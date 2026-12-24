import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import Overview from './Overview'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const order = (id: string, item: object) => ({
  id, orderNumber: `EN-${id}`, status: 'PAID', createdAt: '2026-12-20T10:00:00Z', total: 20,
  items: [{ id, quantity: 1, ...item }],
  shipments: [{ brandId: 7, status: 'AWAITING_SHIPMENT' }],
  shippingSnapshots: [{ brandId: 7, amount: 0 }],
})

const json = (body: unknown) => new Response(JSON.stringify(body))

describe('open tasks and withdrawals', () => {
  it('hands over which order the button belongs to', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      json(url.includes('/brandpartner/me') ? { id: 7 } : url.includes('/brand/orders') ? [order('1', {}), order('3', {})] : [])))
    const onPickOrder = vi.fn()
    render(<Overview onNavigate={vi.fn()} onPickOrder={onPickOrder} />)
    const task = (await screen.findByText('Bestellung EN-3')).closest('li')!
    fireEvent.click(within(task).getByRole('button', { name: /Versenden/ }))
    expect(onPickOrder).toHaveBeenCalledWith('EN-3')
  })

  it('lists only orders with something to answer or to ship, each with its own wording', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/brandpartner/me')) return json({ id: 7 })
      if (url.includes('/brand/orders')) {
        return json([
          order('1', { withdrawn: true }),
          order('2', { withdrawn: true, notShippedConfirmed: true }),
          order('3', {}),
        ])
      }
      return json([])
    }))
    const onNavigate = vi.fn()
    render(<Overview onNavigate={onNavigate} />)

    const open = (await screen.findByText('Bestellung EN-1')).closest('li')!
    expect(within(open).getByText('Widerruf: bitte beantworten')).toBeTruthy()
    expect(within(open).queryByText(/versandbereit/)).toBeNull()
    fireEvent.click(within(open).getByRole('button', { name: /Beantworten/ }))
    expect(onNavigate).toHaveBeenCalledWith('orders')

    expect(screen.queryByText('Bestellung EN-2')).toBeNull()
    const normal = screen.getByText('Bestellung EN-3').closest('li')!
    expect(within(normal).getByText(/bezahlt und versandbereit/)).toBeTruthy()
    expect(within(normal).getByRole('button', { name: /Versenden/ })).toBeTruthy()
    expect(screen.getByText('Zu versenden').parentElement!.textContent).toContain('2')
  })
})
