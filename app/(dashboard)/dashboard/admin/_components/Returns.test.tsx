import { it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import Returns from './Returns'
import { adminReturnsApi } from '@/lib/api/modules/adminReturnsApi'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('does not show returns that could not be loaded as 0 or as an empty list', async () => {
  vi.spyOn(adminReturnsApi, 'getAdminReturns').mockRejectedValue(new Error('500'))
  render(<Returns />)
  expect(await screen.findByText('Retouren konnten nicht geladen werden.')).toBeTruthy()
  expect(screen.queryByText('Keine Retouren vorhanden.')).toBeNull()
  expect(screen.queryByText('Beantragt')).toBeNull()
  expect(screen.queryByText(/\(0\)|0,00/)).toBeNull()
})

it('says that there are no returns when the list is loaded and empty', async () => {
  vi.spyOn(adminReturnsApi, 'getAdminReturns').mockResolvedValue([])
  render(<Returns />)
  expect(await screen.findByText('Keine Retouren vorhanden.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Alle (0)' })).toBeTruthy()
})

it('says how many orders are read, so that a missing older return is no surprise', async () => {
  vi.spyOn(adminReturnsApi, 'getAdminReturns').mockResolvedValue([])
  render(<Returns />)
  expect(await screen.findByText(/Gezeigt werden nur Rückgaben zu den neuesten 200 Bestellungen/)).toBeTruthy()
})
