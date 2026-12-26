import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import ListingsSection from './ListingsSection'
import { brandApi } from '@/lib/api/modules/brandApi'
import { FetchError } from '@/lib/api'
import type { AdminApiProduct, AdminApiVariant, ApiListing } from '@/types/api'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const net = {
  id: 'l1', variantId: 1, region: 'DE', createdAt: '', priceInputMode: 'NET',
  price: 119, priceNet: 100, priceGross: 119, priceVat: 19,
  discountPrice: 95.2, discountPriceNet: 80, discountPriceGross: 95.2,
} as ApiListing

async function openEdit() {
  vi.spyOn(brandApi.listings, 'list').mockResolvedValue([net])
  vi.spyOn(brandApi.variants, 'list').mockResolvedValue([])
  render(<ListingsSection product={{ id: 'p1' } as AdminApiProduct} />)
  fireEvent.click(await screen.findByTitle('Bearbeiten'))
}
const price = () => screen.getByPlaceholderText<HTMLInputElement>('89,95').value
const sale = () => screen.getByPlaceholderText<HTMLInputElement>('69,95').value

describe('editing a NET listing', () => {
  it('prefills the net figures and saves them unchanged', async () => {
    const update = vi.spyOn(brandApi.listings, 'update').mockResolvedValue(net)
    await openEdit()
    expect([price(), sale()]).toEqual(['100', '80'])
    fireEvent.click(screen.getByText('Aktualisieren'))
    expect(update).toHaveBeenCalledWith('p1', 'l1', { price: 100, priceInputMode: 'NET', discountPrice: 80 })
  })

  it('shows the stored figures for the mode switched to, so the sale is not dropped', async () => {
    await openEdit()
    fireEvent.click(screen.getByText('Brutto (inkl. MwSt.)'))
    expect([price(), sale()]).toEqual(['119', '95.2'])
    fireEvent.click(screen.getByText('Netto (exkl. MwSt.)'))
    expect([price(), sale()]).toEqual(['100', '80'])
  })
})

describe('typing a German price', () => {
  async function type(priceText: string, saleText = '') {
    const update = vi.spyOn(brandApi.listings, 'update').mockResolvedValue(net)
    await openEdit()
    fireEvent.click(screen.getByText('Brutto (inkl. MwSt.)'))
    fireEvent.change(screen.getByPlaceholderText('89,95'), { target: { value: priceText } })
    fireEvent.change(screen.getByPlaceholderText('69,95'), { target: { value: saleText } })
    return update
  }

  it('sends 1.299,00 as 1299, not 1.299', async () => {
    const update = await type('1.299,00', '1.099')
    fireEvent.click(screen.getByText('Aktualisieren'))
    expect(update).toHaveBeenCalledWith('p1', 'l1', { price: 1299, priceInputMode: 'GROSS', discountPrice: 1099 })
  })

  it('shows what the customer will pay before saving, including the sale', async () => {
    await type('1.299,00', '1.099')
    expect(screen.getByText('So sehen Kunden den Preis:').parentElement).toHaveTextContent('€ 1.099,00 statt € 1.299,00')
  })

  it('does not send an ambiguous price', async () => {
    const update = await type('1,299')
    fireEvent.click(screen.getByText('Aktualisieren'))
    expect(update).not.toHaveBeenCalled()
    expect(screen.getByText(/^Preis: .*1299,00/)).toBeInTheDocument()
  })
})

describe('one price per variant, only for Deutschland', () => {
  const variant = (id: number, size: string) => ({ id, color: 'BLACK', size }) as unknown as AdminApiVariant
  const eu = { ...net, id: 'l2', variantId: 1, region: 'EU' } as ApiListing

  async function open(listings: ApiListing[], variants: AdminApiVariant[]) {
    vi.spyOn(brandApi.listings, 'list').mockResolvedValue(listings)
    vi.spyOn(brandApi.variants, 'list').mockResolvedValue(variants)
    render(<ListingsSection product={{ id: 'p1' } as AdminApiProduct} />)
    await screen.findByText('Listing hinzufügen')
  }
  const options = () => screen.queryAllByRole('option').map(o => o.textContent)
  const add = () => {
    fireEvent.change(screen.getByPlaceholderText('89,95'), { target: { value: '50' } })
    fireEvent.click(screen.getByText('Listing hinzufügen'))
  }

  it('offers only variants without a price and creates the price for DE', async () => {
    const create = vi.spyOn(brandApi.listings, 'create').mockResolvedValue({ ...net, id: 'l3', variantId: 2 } as ApiListing)
    await open([eu], [variant(1, 'S'), variant(2, 'M'), variant(3, 'L')])
    expect(options()).toEqual(['BLACK M', 'BLACK L'])
    expect(screen.getByText('Deutschland')).toBeInTheDocument()
    add()
    await vi.waitFor(() => expect(options()).toEqual(['BLACK L']))
    expect(create).toHaveBeenCalledWith('p1', expect.objectContaining({ variantId: 2, region: 'DE' }))
    add()
    await vi.waitFor(() => expect(create).toHaveBeenLastCalledWith('p1', expect.objectContaining({ variantId: 3 })))
  })

  it('offers no second price when every variant has one', async () => {
    const create = vi.spyOn(brandApi.listings, 'create')
    await open([net], [variant(1, 'S')])
    expect(options()).toEqual([])
    expect(screen.getByText(/^Jede Variante hat schon einen Preis\./)).toBeInTheDocument()
    add()
    expect(create).not.toHaveBeenCalled()
  })

  it('keeps an old price for another region visible and does not touch its region', async () => {
    const update = vi.spyOn(brandApi.listings, 'update').mockResolvedValue(eu)
    await open([eu], [variant(1, 'S')])
    expect(screen.getByText('Europa')).toBeInTheDocument()
    fireEvent.click(screen.getByTitle('Bearbeiten'))
    fireEvent.click(screen.getByText('Aktualisieren'))
    await vi.waitFor(() => expect(update).toHaveBeenCalled())
    expect(update.mock.calls[0][2]).not.toHaveProperty('region')
  })

  it('shows why the backend refused the price', async () => {
    const text = 'Diese Variante hat schon einen Preis.'
    vi.spyOn(brandApi.listings, 'create').mockRejectedValue(new FetchError(409, text, text))
    await open([], [variant(1, 'S')])
    add()
    expect(await screen.findByText(text)).toBeInTheDocument()
  })
})
