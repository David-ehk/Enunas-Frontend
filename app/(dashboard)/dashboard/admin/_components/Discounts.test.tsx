import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import Discounts from './Discounts'
import { discountsApi } from '@/lib/api'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const figure = (label: string) => screen.getByText(label).parentElement!.textContent

it('shows no 0 for discount codes that could not be loaded', async () => {
  vi.spyOn(discountsApi.admin, 'list').mockRejectedValue(new Error('500'))
  render(<Discounts />)
  expect(await screen.findByText('Rabattcodes konnten nicht geladen werden.')).toBeTruthy()
  for (const label of ['Aktive Codes', 'Admin-Codes', 'Marken-Codes', 'Verwendungen']) {
    expect(figure(label)).toContain('nicht verfügbar')
    expect(figure(label)).not.toMatch(/0 gesamt/)
  }
  expect(screen.queryByText(/\(0\)/)).toBeNull()
  expect(screen.getByRole('heading', { name: /^Rabattcodes/ }).textContent).toBe('Rabattcodes')
})
