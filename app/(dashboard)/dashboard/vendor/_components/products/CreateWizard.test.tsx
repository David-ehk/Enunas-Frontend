import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import CreateWizard from './CreateWizard'
import { brandApi } from '@/lib/api/modules/brandApi'
import { sizeChartApi } from '@/lib/api/modules/sizeChartApi'
import type { AdminApiProduct, ApiBrandPartner, ApiListing } from '@/types/api'

vi.mock('./LookPicker', () => ({
  LookPicker: ({ onEnabledChange }: { onEnabledChange: (on: boolean) => void }) =>
    <button onClick={() => onEnabledChange(true)}>Look anhaken</button>,
  toggleLookSelection: () => [],
}))

beforeEach(() => {
  vi.spyOn(brandApi, 'getMe').mockResolvedValue({} as ApiBrandPartner)
  vi.spyOn(sizeChartApi, 'list').mockResolvedValue([])
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const type = (placeholder: string, value: string) =>
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } })

function toVariants() {
  render(<CreateWizard onBack={() => {}} onCreated={() => {}} />)
  type('z.B. Essentials Hoodie', 'ZZTEST')
  type('Produktbeschreibung…', 'Text')
  type('100% Baumwolle', 'Baumwolle')
  type('Deutschland', 'DE')
  type('30°C Maschinenwäsche', '30 Grad')
  fireEvent.click(screen.getByText('Streetwear'))
  fireEvent.click(screen.getByText('Weiter: Varianten →'))
}

function toPrice() {
  toVariants()
  fireEvent.click(screen.getByRole('button', { name: 'M' }))
  fireEvent.click(screen.getByText(/^1 Variante hinzufügen/))
  fireEvent.click(screen.getByText('Weiter: Preis →'))
}

describe('price step', () => {
  it('creates the listing with 1299 for the typed 1.299,00', async () => {
    vi.spyOn(brandApi.products, 'create').mockResolvedValue({ id: 'p1', variants: [{ id: 7 }] } as unknown as AdminApiProduct)
    const create = vi.spyOn(brandApi.listings, 'create').mockResolvedValue({} as ApiListing)
    toPrice()
    type('89,95', '1.299,00')
    type('69,95', '1.099')
    expect(screen.getByText('So sehen Kunden den Preis:').parentElement).toHaveTextContent('€ 1.099,00 statt € 1.299,00')
    fireEvent.click(screen.getByText('Weiter: Look →'))
    fireEvent.click(screen.getByText('Überspringen'))
    expect(screen.getByText('€ 1.299,00 brutto · Sale € 1.099,00')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Produkt erstellen'))
    await waitFor(() => expect(create).toHaveBeenCalledWith('p1', expect.objectContaining({ price: 1299, discountPrice: 1099 })))
  })

  it('offers only Deutschland and creates the price for it', async () => {
    vi.spyOn(brandApi.products, 'create').mockResolvedValue({ id: 'p1', variants: [{ id: 7 }] } as unknown as AdminApiProduct)
    const create = vi.spyOn(brandApi.listings, 'create').mockResolvedValue({} as ApiListing)
    toPrice()
    expect(screen.getByText('Deutschland')).toBeInTheDocument()
    expect(screen.queryByText('Europa')).toBeNull()
    expect(screen.queryByText(/Weitere Regionen/)).toBeNull()
    type('89,95', '50')
    fireEvent.click(screen.getByText('Weiter: Look →'))
    fireEvent.click(screen.getByText('Überspringen'))
    fireEvent.click(screen.getByText('Produkt erstellen'))
    await waitFor(() => expect(create).toHaveBeenCalledWith('p1', expect.objectContaining({ region: 'DE' })))
  })

  it('stops at an ambiguous price', () => {
    toPrice()
    type('89,95', '1,299')
    fireEvent.click(screen.getByText('Weiter: Look →'))
    expect(screen.getByText(/^Preis: .*1299,00/)).toBeInTheDocument()
  })
})

describe('variants step', () => {
  it('does not go on with a negative stock', () => {
    toVariants()
    fireEvent.click(screen.getByRole('button', { name: 'M' }))
    fireEvent.click(screen.getByText(/^1 Variante hinzufügen/))
    fireEvent.change(screen.getAllByRole('spinbutton').find(i => (i as HTMLInputElement).value === '1' && i.closest('.flex-1'))!, { target: { value: '-5' } })
    fireEvent.click(screen.getByText('Weiter: Preis →'))
    expect(screen.getByText('Der Bestand muss eine ganze Zahl ab 0 sein.')).toBeInTheDocument()
  })
})

// The backend refuses an enabled look without products; the review already says "Übersprungen".
it('creates the product without a look when it was ticked but nothing was chosen', async () => {
  const create = vi.spyOn(brandApi.products, 'create').mockResolvedValue({ id: 'p1', variants: [] } as unknown as AdminApiProduct)
  toPrice()
  type('89,95', '50')
  fireEvent.click(screen.getByText('Weiter: Look →'))
  fireEvent.click(screen.getByText('Look anhaken'))
  fireEvent.click(screen.getByText('Weiter →'))
  expect(screen.getByText(/^Übersprungen/)).toBeInTheDocument()
  fireEvent.click(screen.getByText('Produkt erstellen'))
  await waitFor(() => expect(create).toHaveBeenCalledWith(
    expect.objectContaining({ completeTheLookEnabled: false, completeTheLookProductIds: [] })))
})
