// A visitor must never have to tap a homepage video. When the phone refuses to autoplay it,
// the same clip is shown as an animated image, which needs no permission.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { act, cleanup, render } from '@testing-library/react'
import Hero from './Hero'
import FounderQuote from './FounderQuote'
import Subscribe from './Subscribe'

/** The number counts the files the backup shows besides its own image: portrait cut and poster. */
const SECTIONS = [
  ['Hero', Hero, 2],
  ['FounderQuote', FounderQuote, 1],
  ['Subscribe', Subscribe, 0],
] as const

function phone(play: () => Promise<void>) {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play)
}

async function renderOnScreen(Component: React.ComponentType) {
  const { container } = render(<Component />)
  await act(async () => {})
  return container
}

describe.each(SECTIONS)('%s on a phone', (_name, Component, alsoShown) => {
  beforeEach(() => {
    // Missing in jsdom.
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    // Every observed element is on screen straight away.
    vi.stubGlobal('IntersectionObserver', class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as unknown as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      disconnect() {}
      unobserve() {}
    })
    vi.stubGlobal('matchMedia', () => ({
      matches: false, addEventListener: () => {}, removeEventListener: () => {},
    }))
  })
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('that refuses autoplay shows the animated image instead of the video', async () => {
    phone(() => Promise.reject(new DOMException('blocked', 'NotAllowedError')))
    const container = await renderOnScreen(Component)

    expect(container.querySelector('video')).toBeNull()
    const image = container.querySelector<HTMLImageElement>('img[src$=".webp"]')!
    expect(image).not.toBeNull()
    expect(existsSync(join(process.cwd(), 'public', image.getAttribute('src')!))).toBe(true)

    const others = [
      ...Array.from(container.querySelectorAll('source'), source => source.getAttribute('srcset')!),
      ...Array.from(image.style.backgroundImage.matchAll(/url\("?([^")]+)"?\)/g), match => match[1]),
    ]
    expect(others).toHaveLength(alsoShown)
    for (const file of others) expect(existsSync(join(process.cwd(), 'public', file)), file).toBe(true)
  })

  it.each([
    ['allows autoplay', () => Promise.resolve()],
    ['only interrupts loading', () => Promise.reject(new DOMException('interrupted', 'AbortError'))],
  ])('that %s keeps the video', async (_case, play) => {
    phone(play)
    const container = await renderOnScreen(Component)

    expect(container.querySelector('video')).not.toBeNull()
    expect(container.querySelector('img[src$=".webp"]')).toBeNull()
  })
})
