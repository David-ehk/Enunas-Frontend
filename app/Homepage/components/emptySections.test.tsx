import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import PopularProduct from './PopularProduct'
import NewProducts from './NewProducts'

const api = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('@/lib/api', async (load) => ({ ...(await load<object>()), productApi: api }))
vi.mock('@/hooks/use-scroll-animation', () => ({ useScrollAnimation: () => ({ ref: { current: null }, isVisible: true }) }))
vi.mock('./PopularProductCard', () => ({ default: ({ productName }: { productName: string }) => <p>{productName}</p> }))

const product = {
  id: '7', name: 'Track Jacket', brandName: 'Studio', slug: 'track-jacket', price: 89, currency: 'EUR',
  available: true, images: ['cover.jpg'], colours: [], variants: [],
}
const notice = () => screen.queryByText('Warte ab, leicht zu früh.')

beforeEach(() => vi.resetAllMocks())

describe.each([['Unsere Favoriten', PopularProduct], ['Neue Arrivals', NewProducts]])('%s', (_, Section) => {
  it('tells the visitor to wait while the shop has no products', async () => {
    api.list.mockResolvedValue({ content: [] })
    await act(async () => { render(<Section />) })
    expect(notice()).toBeInTheDocument()
  })

  it('shows the products and no notice once there are some', async () => {
    api.list.mockResolvedValue({ content: [product] })
    await act(async () => { render(<Section />) })
    expect(screen.getByText('Track Jacket')).toBeInTheDocument()
    expect(notice()).toBeNull()
  })

  it('does not claim to be too early when the products could not be loaded', async () => {
    api.list.mockRejectedValue(new Error('offline'))
    await act(async () => { render(<Section />) })
    expect(notice()).toBeNull()
  })
})
