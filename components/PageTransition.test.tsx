// The curtain is a brand moment for arriving on the site. It must never stand between a shopper
// and the next page, and never wait for videos (ISS-0051).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'

let pathname = '/'
const push = vi.fn()
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push }),
}))

// A fresh module per test: each one is a new page load.
async function load() {
  vi.resetModules()
  return (await import('./PageTransition')).default
}

const curtain = (root: ParentNode) => root.querySelector<HTMLElement>('.page-curtain')

/** Puts the server HTML on the page and runs its inline script, as the browser does while parsing. */
async function arrive({ referrer, type }: { referrer: string; type: string }) {
  const PageTransition = await load()
  document.body.innerHTML = renderToStaticMarkup(<PageTransition />)
  vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer)
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type } as unknown as PerformanceEntry])
  const script = document.body.querySelector('script')!
  vi.spyOn(document, 'currentScript', 'get').mockReturnValue(script)
  new Function(script.textContent!)()
  return curtain(document.body)!
}

beforeEach(() => {
  pathname = '/'
  push.mockClear()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
})

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('page curtain', () => {
  it('leaves link clicks alone, so the next page starts loading at once', async () => {
    // A product page has no cover on arrival, so nothing else is holding the click back.
    pathname = '/bekleidung/nike/air-max'
    const PageTransition = await load()
    const { container } = render(<><PageTransition /><a href="/marken">Marken</a></>)
    let taken = true
    const link = container.querySelector('a')!
    link.addEventListener('click', e => { taken = e.defaultPrevented; e.preventDefault() })
    fireEvent.click(link)
    expect(taken).toBe(false)
  })

  it('shows when someone arrives from elsewhere', async () => {
    const element = await arrive({ referrer: 'https://www.google.com/', type: 'navigate' })
    expect(element.style.display).not.toBe('none')
  })

  it.each([
    ['a page load from inside the site', { referrer: `${window.location.origin}/neu`, type: 'navigate' }],
    ['a reload', { referrer: '', type: 'reload' }],
    ['back or forward', { referrer: '', type: 'back_forward' }],
  ])('stays away on %s', async (_name, visit) => {
    const element = await arrive(visit)
    expect(element.style.display).toBe('none')
  })

  it('does not play again when the shop layout is mounted a second time', async () => {
    const PageTransition = await load()
    const first = render(<PageTransition />)
    expect(curtain(first.container)).not.toBeNull()
    first.unmount()
    expect(curtain(render(<PageTransition />).container)).toBeNull()
  })

  it('does not appear when a visit that began on a product page moves on', async () => {
    pathname = '/bekleidung/nike/air-max'
    const PageTransition = await load()
    const { container, rerender } = render(<PageTransition />)
    expect(curtain(container)).toBeNull()
    pathname = '/'
    rerender(<PageTransition />)
    expect(curtain(container)).toBeNull()
  })

  // The owner's wish: Drops opens with the purple screen, also from inside the shop.
  it('shows each time a shopper moves on to the Drops page, and only there', async () => {
    pathname = '/bekleidung/nike/air-max'
    const PageTransition = await load()
    const { container, rerender } = render(<PageTransition />)
    const goTo = (path: string) => { pathname = path; rerender(<PageTransition />) }

    goTo('/drop')
    const first = curtain(container)
    expect(first).not.toBeNull()
    goTo('/marken')
    expect(curtain(container)).toBeNull()
    goTo('/drop')
    expect(curtain(container)).not.toBeNull()
    expect(curtain(container)).not.toBe(first)
  })

  it('shows when the menu loads the Drops page anew, but not on a reload there', async () => {
    pathname = '/drop'
    const fromMenu = await arrive({ referrer: `${window.location.origin}/`, type: 'navigate' })
    expect(fromMenu.style.display).not.toBe('none')
    const reload = await arrive({ referrer: `${window.location.origin}/`, type: 'reload' })
    expect(reload.style.display).toBe('none')
  })

  it('shows only one curtain when a visit starts on the Drops page', async () => {
    pathname = '/drop'
    const PageTransition = await load()
    const { container } = render(<PageTransition />)
    expect(container.querySelectorAll('.page-curtain')).toHaveLength(1)
  })

  it('shows again when a visit that started on the Drops page comes back to it', async () => {
    pathname = '/drop'
    const PageTransition = await load()
    const { container, rerender } = render(<PageTransition />)
    const arrival = curtain(container)
    pathname = '/marken'
    rerender(<PageTransition />)
    pathname = '/drop'
    rerender(<PageTransition />)
    const all = [...container.querySelectorAll('.page-curtain')]
    expect(all.filter(element => element !== arrival)).toHaveLength(1)
  })

  it('shows on Drops when the shop layout is mounted again there', async () => {
    const PageTransition = await load()
    render(<PageTransition />).unmount()
    pathname = '/drop'
    expect(curtain(render(<PageTransition />).container)).not.toBeNull()
  })
})
