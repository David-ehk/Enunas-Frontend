import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import BrandShippingProfile from './BrandShippingProfile'
import { adminApi } from '@/lib/api'
import { publicBrandApi } from '@/lib/api/modules/publicBrandApi'
import type { AdminBrand } from '@/types/api'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const brand = (extra: object) => ({ id: '3', brandName: 'Acme', ...extra }) as AdminBrand
const inputs = () => screen.getAllByRole<HTMLInputElement>('textbox').map(i => i.value)

async function edit(b: AdminBrand, onSaved: (id: string, patch: object) => void = () => {}) {
  vi.spyOn(publicBrandApi, 'getShippingOrNull').mockResolvedValue({ cost: 5, freeShippingThreshold: null })
  render(<BrandShippingProfile brand={b} onSaved={onSaved} />)
  fireEvent.click(screen.getByText('Bearbeiten'))
  await screen.findByText('Speichern')
}

describe('admin shipping profile form', () => {
  it('shows the stored values, including an explicit 5 € rate', async () => {
    await edit(brand({ shippingProfile: { shippingCost: 5, freeShippingThreshold: 80, originCountry: 'AT', avgShippingDays: 4 } }))
    expect(inputs()).toEqual(['5', '80', 'AT'])
  })

  it('blocks saving when the stored values were not delivered', async () => {
    await edit(brand({}))
    expect(screen.getByText<HTMLButtonElement>('Speichern').disabled).toBe(true)
  })

  it('leaves delivery days to the brand and hands on the profile the server stored', async () => {
    const stored = { shippingCost: 6, freeShippingThreshold: null, originCountry: 'DE', avgShippingDays: 7 }
    const save = vi.spyOn(adminApi.brands, 'setShippingProfile').mockResolvedValue(brand({ shippingProfile: stored }))
    const onSaved = vi.fn()
    await edit(brand({ shippingProfile: { shippingCost: 6, freeShippingThreshold: null, originCountry: 'DE', avgShippingDays: 4 } }), onSaved)
    fireEvent.click(screen.getByText('Speichern'))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(save).toHaveBeenCalledWith('3', { shippingCost: 6, freeShippingThreshold: null, originCountry: 'DE' })
    expect(onSaved).toHaveBeenCalledWith('3', { shippingProfile: stored })
  })
})
