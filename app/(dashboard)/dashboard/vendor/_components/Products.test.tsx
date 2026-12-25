import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import Products from './Products'
import { brandApi } from '@/lib/api/modules/brandApi'
import { FetchError } from '@/lib/api'
import { germanErrorMessage } from '@/lib/api/errorCopy'
import type { AdminApiProduct } from '@/types/api'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const tryToDelete = async (status: string) => {
  vi.spyOn(brandApi.products, 'getMy').mockResolvedValue([{ id: '1', name: 'Jacke', status }] as unknown as AdminApiProduct[])
  vi.spyOn(brandApi.listings, 'list').mockResolvedValue([])
  vi.spyOn(brandApi.variants, 'list').mockResolvedValue([])
  vi.spyOn(brandApi.products, 'delete').mockRejectedValue(
    new FetchError(409, germanErrorMessage(409, 'has been ordered', 'PRODUCT_HAS_ORDERS'), 'has been ordered', 'PRODUCT_HAS_ORDERS'))
  render(<Products />)
  const row = (await screen.findByText('Jacke')).closest('tr')!
  fireEvent.click(row.querySelector('.lucide-trash-2')!.closest('button')!)
  fireEvent.click(screen.getByRole('button', { name: 'Löschen bestätigen' }))
  return (await screen.findByText(/bereits bestellt/)).textContent
}

it('offers no archive for an ordered product that Enunas blocked', async () => {
  expect(await tryToDelete('SUSPENDED')).not.toMatch(/[Aa]rchiv/)
  expect(screen.queryByRole('button', { name: 'Stattdessen archivieren' })).toBeNull()
})
