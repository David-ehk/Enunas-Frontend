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

it('does not say that no order is excluded when the list could not be loaded', async () => {
  vi.spyOn(businessApi, 'listExcluded').mockRejectedValue(new Error('500'))
  render(<BusinessExcluded orders={[]} />)
  expect(await screen.findByText('Aktion fehlgeschlagen.')).toBeTruthy()
  expect(screen.queryByText('Keine Bestellung ausgeschlossen.')).toBeNull()
  expect(screen.getByRole('heading', { name: /^Ausgeschlossene Bestellungen/ }).textContent).toBe('Ausgeschlossene Bestellungen')
})
