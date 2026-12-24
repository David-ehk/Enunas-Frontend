import { it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import Analytics from './Analytics'
import { businessApi } from '@/lib/api/modules/businessApi'
import type { ApiOrder } from '@/types/api'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const order = (id: string, status: string, total: number, daysAgo: number) =>
  ({ id, status, total, items: [], createdAt: new Date(Date.now() - daysAgo * 86_400_000).toISOString() }) as unknown as ApiOrder
const cell = (label: string) => screen.getByText(label).parentElement!

it('shows the 7 and 30 day sales that used to be on the overview, paid orders only', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(businessApi, 'listExcluded').mockResolvedValue([])
  render(<Analytics orders={[order('1', 'PAID', 100, 1), order('2', 'PAID', 50, 20), order('3', 'PENDING', 900, 1), order('4', 'PAID', 70, 40)]} />)
  expect(within(cell('7 Tage')).getByText('€ 100,00')).toBeTruthy()
  expect(within(cell('30 Tage')).getByText('€ 150,00')).toBeTruthy()
  expect(within(cell('Ø Bestellwert, 30 Tage')).getByText('€ 75,00')).toBeTruthy()
})
