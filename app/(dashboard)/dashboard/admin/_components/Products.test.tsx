import { it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Products from './Products'
import { adminApi, brandApi } from '@/lib/api'
import type { AdminApiProduct } from '@/types/api'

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
