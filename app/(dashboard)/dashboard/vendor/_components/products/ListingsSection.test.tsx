import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import ListingsSection from './ListingsSection'
import { brandApi } from '@/lib/api/modules/brandApi'
import type { AdminApiProduct, ApiListing } from '@/types/api'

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
