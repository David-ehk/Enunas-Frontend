import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Products from './Products'
import { adminApi, brandApi } from '@/lib/api'
import type { AdminApiProduct, AdminBrand, ApiOrder } from '@/types/api'

beforeEach(() => { vi.spyOn(adminApi.brands, 'getAll').mockResolvedValue([]) })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('counts blocked and active products in their tabs and lists them there', async () => {
  vi.spyOn(brandApi.listings, 'list').mockResolvedValue([])
  vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
    { id: 1, name: 'Jacke Eins', brandName: 'Acme', status: 'SUSPENDED', createdAt: '2026-12-01T10:00:00' },
    { id: 2, name: 'Hose Zwei', brandName: 'Acme', status: 'ACTIVE', createdAt: '2026-12-01T10:00:00' },
  ] as unknown as AdminApiProduct[])
  render(<Products orders={[]} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Gesperrt (1)' }))
  expect(screen.getByText('Jacke Eins')).toBeTruthy()
  expect(screen.queryByText('Hose Zwei')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Genehmigt (1)' }))
  expect(screen.getByText('Hose Zwei')).toBeTruthy()
})

it('offers to reactivate only the product an admin hid, not one the brand took off', async () => {
  vi.spyOn(brandApi.listings, 'list').mockResolvedValue([])
  vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
    { id: 1, name: 'Jacke Eins', brandName: 'Acme', status: 'SUSPENDED', createdAt: '2026-12-01T10:00:00' },
    { id: 3, name: 'Hemd Drei', brandName: 'Acme', status: 'INACTIVE', createdAt: '2026-12-01T10:00:00' },
  ] as unknown as AdminApiProduct[])
  const approve = vi.spyOn(adminApi.products, 'approve').mockResolvedValue(undefined as never)
  render(<Products orders={[]} />)
  const inactive = within((await screen.findByText('Hemd Drei')).closest('tr')!)
  expect(inactive.getByText('Deaktiviert')).toBeTruthy()
  expect(inactive.queryByTitle('Reaktivieren')).toBeNull()
  fireEvent.click(screen.getByTitle('Reaktivieren'))
  expect(await screen.findByRole('button', { name: 'Genehmigt (1)' })).toBeTruthy()
  expect(approve.mock.calls).toEqual([[1]])
  expect(inactive.getByText('Deaktiviert')).toBeTruthy()
})

it('says that a product of a suspended brand is not in the shop, also after it was reactivated', async () => {
  const hint = 'Marke gesperrt, erst nach Freigabe der Marke sichtbar'
  vi.spyOn(brandApi.listings, 'list').mockResolvedValue([])
  vi.spyOn(adminApi.brands, 'getAll').mockResolvedValue([{ id: 7, status: 'SUSPENDED' }, { id: 8, status: 'ACTIVE' }] as unknown as AdminBrand[])
  vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
    { id: 1, name: 'Jacke Eins', brandName: 'Acme', brandId: 7, status: 'SUSPENDED', createdAt: '2026-12-01T10:00:00' },
    { id: 2, name: 'Hose Zwei', brandName: 'Bolt', brandId: 8, status: 'SUSPENDED', createdAt: '2026-12-01T10:00:00' },
  ] as unknown as AdminApiProduct[])
  vi.spyOn(adminApi.products, 'approve').mockResolvedValue(undefined as never)
  render(<Products orders={[]} />)
  const blocked = within((await screen.findByText('Jacke Eins')).closest('tr')!)
  expect(await blocked.findByText(hint)).toBeTruthy()
  expect(within(screen.getByText('Hose Zwei').closest('tr')!).queryByText(hint)).toBeNull()
  fireEvent.click(blocked.getByTitle('Reaktivieren'))
  expect(await blocked.findByText('Genehmigt')).toBeTruthy()
  expect(blocked.getByText(hint)).toBeTruthy()
})

it('names a product the brand archived in German, apart from the tab "Archiviert"', async () => {
  vi.spyOn(brandApi.listings, 'list').mockResolvedValue([])
  vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
    { id: 4, name: 'Rock Vier', brandName: 'Acme', status: 'ARCHIVED', createdAt: '2026-12-01T10:00:00' },
  ] as unknown as AdminApiProduct[])
  render(<Products orders={[]} />)
  expect(within((await screen.findByText('Rock Vier')).closest('tr')!).getByText('Von Marke archiviert')).toBeTruthy()
})

it('does not show a product as unsold when the orders could not be loaded', async () => {
  vi.spyOn(brandApi.listings, 'list').mockResolvedValue([])
  vi.spyOn(adminApi.brands, 'getAll').mockResolvedValue([])
  vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
    { id: 1, name: 'Jacke Eins', brandName: 'Acme', status: 'ACTIVE', createdAt: '2026-12-01T10:00:00' },
  ] as unknown as AdminApiProduct[])
  render(<Products orders={null} />)
  const row = within((await screen.findByText('Jacke Eins')).closest('tr')!)
  expect(row.getByText('nicht verfügbar')).toBeTruthy()
})

it('says that a product the admin hid also has to be reactivated when its brand is blocked', async () => {
  vi.spyOn(brandApi.listings, 'list').mockResolvedValue([])
  vi.spyOn(adminApi.brands, 'getAll').mockResolvedValue([{ id: 7, status: 'SUSPENDED' }] as unknown as AdminBrand[])
  vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
    { id: 1, name: 'Jacke Eins', brandName: 'Acme', brandId: 7, status: 'SUSPENDED', createdAt: '2026-12-01T10:00:00' },
    { id: 2, name: 'Hose Zwei', brandName: 'Acme', brandId: 7, status: 'ACTIVE', createdAt: '2026-12-01T10:00:00' },
  ] as unknown as AdminApiProduct[])
  render(<Products orders={[]} />)
  const hint = 'Danach auch das Produkt reaktivieren.'
  expect(await within((await screen.findByText('Jacke Eins')).closest('tr')!).findByText(hint)).toBeTruthy()
  expect(within(screen.getByText('Hose Zwei').closest('tr')!).queryByText(hint)).toBeNull()
})

it('says that a product of a rejected brand is not in the shop', async () => {
  vi.spyOn(brandApi.listings, 'list').mockResolvedValue([])
  vi.spyOn(adminApi.brands, 'getAll').mockResolvedValue([{ id: 7, status: 'REJECTED' }] as unknown as AdminBrand[])
  vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
    { id: 1, name: 'Jacke Eins', brandName: 'Acme', brandId: 7, status: 'ACTIVE', createdAt: '2026-12-01T10:00:00' },
  ] as unknown as AdminApiProduct[])
  render(<Products orders={[]} />)
  expect(await screen.findByText('Marke abgelehnt, erst nach Freigabe der Marke sichtbar')).toBeTruthy()
})

it.each([
  [100, 'nicht verfügbar', 'Meistverkauft (nicht verfügbar)', true],
  [99, '99×', 'Meistverkauft', false],
])('counts and sorts by sales only when no older orders can be missing (%i loaded)', async (loaded, sold, option, disabled) => {
  vi.spyOn(brandApi.listings, 'list').mockResolvedValue([])
  vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
    { id: 1, name: 'Jacke Eins', brandName: 'Acme', status: 'ACTIVE', createdAt: '2026-12-01T10:00:00', variants: [{ sku: 'AAA' }] },
  ] as unknown as AdminApiProduct[])
  const orders = Array.from({ length: loaded }, (_, id) =>
    ({ id, status: 'PAID', createdAt: '2026-12-01T10:00:00', items: [{ variantSku: 'AAA', quantity: 1, lineTotal: 10 }] })) as unknown as ApiOrder[]
  render(<Products orders={orders} />)
  expect(within((await screen.findByText('Jacke Eins')).closest('tr')!).getByText(sold)).toBeTruthy()
  expect(screen.getByRole<HTMLOptionElement>('option', { name: option }).disabled).toBe(disabled)
})

it('does not show products that could not be loaded as an empty catalogue', async () => {
  vi.spyOn(adminApi.products, 'getAll').mockRejectedValue(new Error('500'))
  render(<Products orders={[]} />)
  expect(await screen.findByText('Produkte konnten nicht geladen werden.')).toBeTruthy()
  expect(screen.queryByText('Keine Produkte gefunden.')).toBeNull()
  expect(screen.getByRole('heading', { name: /^Produkte/ }).textContent).toBe('Produkte')
  expect(screen.getByRole('button', { name: 'Ausstehend' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /\(0\)/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^Archiviert/ }))
  expect(screen.getByText('Produkte konnten nicht geladen werden.')).toBeTruthy()
})

it('asks before it hides a product', async () => {
  vi.spyOn(brandApi.listings, 'list').mockResolvedValue([])
  vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
    { id: 2, name: 'Hose Zwei', brandName: 'Acme', status: 'ACTIVE', createdAt: '2026-12-01T10:00:00' },
  ] as unknown as AdminApiProduct[])
  const hide = vi.spyOn(adminApi.products, 'hide').mockResolvedValue(undefined as never)
  render(<Products orders={[]} />)
  fireEvent.click(await screen.findByTitle('Verstecken'))
  expect(screen.getByText(/Das Produkt ist danach nicht mehr im Shop/)).toBeTruthy()
  expect(hide).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Produkt verstecken' }))
  expect(await screen.findByTitle('Reaktivieren')).toBeTruthy()
  expect(hide.mock.calls).toEqual([[2]])
  expect(screen.queryByRole('button', { name: 'Produkt verstecken' })).toBeNull()
})

describe('editing a product', () => {
  const update = async (change: () => void) => {
    vi.spyOn(brandApi.listings, 'list').mockResolvedValue([])
    vi.spyOn(brandApi.images, 'list').mockResolvedValue([])
    vi.spyOn(brandApi.videos, 'list').mockResolvedValue([])
    vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
      { id: 2, name: 'Hose Zwei', brandName: 'Acme', status: 'ACTIVE', createdAt: '2026-12-01T10:00:00', inspirationStory: 'Vom Meer.' },
    ] as unknown as AdminApiProduct[])
    const save = vi.spyOn(adminApi.products, 'update').mockResolvedValue({} as never)
    render(<Products orders={[]} />)
    fireEvent.click(await screen.findByTitle('Bearbeiten'))
    change()
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    return save
  }

  it('sends an empty text when the story was switched off, null would keep it', async () => {
    const save = await update(() => fireEvent.click(screen.getByTitle('Deaktivieren')))
    expect(save.mock.calls[0][1]).toMatchObject({ inspirationStory: '' })
  })

  it('does not save a product without a name', async () => {
    const save = await update(() => fireEvent.change(screen.getByDisplayValue('Hose Zwei'), { target: { value: '  ' } }))
    expect(save).not.toHaveBeenCalled()
    expect(screen.getByText('Darf nicht leer sein: Name.')).toBeTruthy()
  })
})
