import { it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import VariantsPanel from './VariantsPanel'
import { brandApi } from '@/lib/api/modules/brandApi'
import { FetchError } from '@/lib/api'
import type { AdminApiProduct, AdminApiVariant } from '@/types/api'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

async function deleteFails(error: Error) {
  vi.spyOn(brandApi.variants, 'list').mockResolvedValue([{ id: '7', color: 'BLACK', size: 'M', sku: 'SKU7', stockQuantity: 3 }] as AdminApiVariant[])
  vi.spyOn(brandApi.variants, 'delete').mockRejectedValue(error)
  render(<VariantsPanel product={{ id: 'p1', name: 'Hoodie' } as AdminApiProduct} onBack={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Variante löschen' }))
  return (await screen.findByRole('alert')).textContent
}

it('says what to do when the variant still has a price or was sold', async () => {
  const text = await deleteFails(new FetchError(409, 'Data integrity violation', 'Data integrity violation'))
  expect(text).toMatch(/lösche .*Preisgestaltung.* den Preis/)
  expect(text).toMatch(/schon bestellt.*Bestand auf 0/)
  expect(text).not.toContain('integrity')
  expect(screen.getByText('SKU7')).toBeTruthy()
})

it('shows the reason of the backend for any other conflict', async () => {
  const locked = 'Deine Marke ist gesperrt. Produkte und Rabattcodes kannst du gerade nicht ändern.'
  expect(await deleteFails(new FetchError(409, locked, locked))).toBe(locked)
})

it('is not silent without an answer', async () => {
  expect(await deleteFails(new TypeError('Failed to fetch'))).toMatch(/^Die Variante konnte nicht gelöscht werden\./)
})

it('shows the product photo when the backend sends images as objects', () => {
  vi.spyOn(brandApi.variants, 'list').mockResolvedValue([])
  const product = { id: 'p1', name: 'Hoodie', images: [{ imageUrl: 'https://cdn.test/a.jpg' }] } as unknown as AdminApiProduct
  const { container } = render(<VariantsPanel product={product} onBack={() => {}} />)
  expect(container.querySelector('img')?.getAttribute('src')).toBe('https://cdn.test/a.jpg')
})
