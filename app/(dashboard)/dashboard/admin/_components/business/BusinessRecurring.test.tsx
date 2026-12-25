import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import BusinessRecurring from './BusinessRecurring'
import { businessApi } from '@/lib/api/modules/businessApi'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('does not say that there are no recurring costs when they could not be loaded', async () => {
  vi.spyOn(businessApi, 'suppliers').mockResolvedValue([])
  vi.spyOn(businessApi, 'listRecurring').mockRejectedValue(new Error('500'))
  render(<BusinessRecurring />)
  expect(await screen.findByText('Aktion fehlgeschlagen.')).toBeTruthy()
  expect(screen.queryByText('Noch keine wiederkehrenden Kosten.')).toBeNull()
  expect(screen.getByRole('heading', { name: /^Wiederkehrende Kosten/ }).textContent).toBe('Wiederkehrende Kosten')
})
