import { useSyncExternalStore } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import BekleidungPage from './page'
import { productApi } from '@/lib/api'
import type { ApiProduct } from '@/types/api'

// Like Next: useSearchParams follows the address, also after history.replaceState.
const listeners = new Set<() => void>()
const originalReplace = window.history.replaceState.bind(window.history)
const follow = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
vi.mock('next/navigation', async () => {
  const { useMemo } = await import('react')
  return {
    usePathname: () => '/bekleidung',
    useRouter: () => ({ push: vi.fn() }),
    useSearchParams: () => {
      const search = useSyncExternalStore(follow, () => window.location.search)
      return useMemo(() => new URLSearchParams(search), [search])
    },
  }
})
vi.mock('@/app/Homepage/components/PopularProductCard', () => ({ default: ({ productName }: { productName: string }) => <p>{productName}</p> }))
vi.mock('./components/BlurFilterBar', () => ({ default: () => null }))

const goTo = (address: string) => window.history.replaceState(null, '', address)
const product = (id: string, name: string, gender: string, productType: string) =>
  ({ id, name, gender, productType, brandName: 'Acme', category: 'CLOTHING', price: 10, images: [], colours: [], sizes: ['M'] }) as unknown as ApiProduct

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  Element.prototype.scrollTo = vi.fn() as typeof Element.prototype.scrollTo
  window.history.replaceState = (...args) => { originalReplace(...args); listeners.forEach(l => l()) }
  vi.spyOn(productApi, 'listAll').mockResolvedValue([
    product('1', 'Damenschuh', 'FEMALE', 'SNEAKERS'), product('2', 'Herrenschuh', 'MALE', 'SNEAKERS'), product('3', 'Herrenhoodie', 'MALE', 'HOODIE'),
  ])
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); originalReplace(null, '', '/') })

it('shows what a new link asks for, not what was chosen before', async () => {
  goTo('/bekleidung?gender=damen')
  render(<BekleidungPage />)
  expect(await screen.findByText('Damenschuh')).toBeInTheDocument()
  act(() => goTo('/bekleidung?gender=herren&cat=schuhe'))
  expect(await screen.findByText('Herrenschuh')).toBeInTheDocument()
  expect(screen.queryByText('Damenschuh')).toBeNull()
  expect(screen.queryByText('Herrenhoodie')).toBeNull()
  expect(window.location.search).toBe('?gender=herren&cat=schuhe')
})

it('writes a choice into the address, and a category link keeps it', async () => {
  goTo('/bekleidung?groessen=M&q=hoodie')
  render(<BekleidungPage />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Herren' })).toBeInTheDocument())
  fireEvent.click(screen.getByRole('button', { name: 'Herren' }))
  fireEvent.click(screen.getByRole('button', { name: 'Damen' }))
  expect(window.location.search).toBe('?q=hoodie&gender=herren&gender=damen&groessen=M')
  // A category starts from the whole shop, so the search ends; the filters stay.
  const link = new URL((await screen.findByRole('link', { name: 'Schuhe' })).getAttribute('href')!, 'http://x')
  expect(link.searchParams.getAll('gender')).toEqual(['herren', 'damen'])
  expect(link.searchParams.getAll('groessen')).toEqual(['M'])
  expect(link.searchParams.get('cat')).toBe('schuhe')
  expect(link.searchParams.has('q')).toBe(false)
})

it('clears category and filters together', async () => {
  goTo('/bekleidung?cat=jeans&farben=RED&gender=herren')
  render(<BekleidungPage />)
  fireEvent.click(await screen.findByRole('button', { name: 'Filter zurücksetzen' }))
  expect(await screen.findByText('Herrenschuh')).toBeInTheDocument()
  expect(window.location.search).toBe('?gender=herren')
})
