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
