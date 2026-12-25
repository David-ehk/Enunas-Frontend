import { it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import BusinessExcluded from './BusinessExcluded'
import { businessApi } from '@/lib/api/modules/businessApi'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('does not say "no matching order" when the orders could not be loaded', async () => {
  vi.spyOn(businessApi, 'listExcluded').mockResolvedValue([])
  render(<BusinessExcluded orders={null} />)
  await screen.findByText('Keine Bestellung ausgeschlossen.')
  fireEvent.click(screen.getByRole('button', { name: /ausschließen/ }))
  expect(screen.getByText('Bestellungen konnten nicht geladen werden.')).toBeTruthy()
  expect(screen.queryByText('Keine passende Bestellung.')).toBeNull()
})
