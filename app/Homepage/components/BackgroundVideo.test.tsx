// The backup for phones that refuse autoplay is a large file. Until it moves, the visitor must
// keep seeing the still picture, not a white hole where the video was.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import BackgroundVideo from './BackgroundVideo'

describe('BackgroundVideo on a phone that refuses autoplay', () => {
  beforeEach(() => {
    // Missing in jsdom.
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new DOMException('blocked', 'NotAllowedError'))
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  })
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  async function backup(portraitSrc?: string) {
    const { container } = render(
      <BackgroundVideo src="https://x/v.mp4" fallbackSrc="/v.webp" fallbackPortraitSrc={portraitSrc} poster="/p.webp" priority />)
    await act(async () => {})
    expect(container.querySelector('video')).toBeNull()
    return { img: container.querySelector('img')!, source: container.querySelector('source') }
  }

  it('keeps the poster behind the backup while that is loading', async () => {
    const { img } = await backup()
    expect(img.getAttribute('src')).toBe('/v.webp')
    expect(img.style.backgroundImage).toContain('/p.webp')
    expect(img.hasAttribute('poster')).toBe(false)
  })

  it('stops downloading the video before the backup is fetched', async () => {
    const srcWhenReset: (string | null)[] = []
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(function (this: HTMLMediaElement) {
      srcWhenReset.push(this.getAttribute('src'))
    })
    await backup()
    expect(srcWhenReset).toEqual([null])
  })

  it('sends an upright screen only the part it can show', async () => {
    const { source } = await backup('/v-portrait.webp')
    expect(source?.getAttribute('srcset')).toBe('/v-portrait.webp')
    expect(source?.getAttribute('media')).toBe('(max-aspect-ratio: 3/4)')
  })
})

describe('BackgroundVideo whose file cannot be loaded', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  })
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  const show = () => render(<BackgroundVideo src="https://x/v.mp4" fallbackSrc="/v.webp" priority />).container

  it('shows the backup when the download breaks off', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    const container = show()
    await act(async () => {})
    fireEvent.error(container.querySelector('video')!)
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/v.webp')
  })

  it('keeps the still picture for a visitor who prefers reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    const { container } = render(<BackgroundVideo src="https://x/v.mp4" fallbackSrc="/v.webp" priority pauseOnReducedMotion />)
    fireEvent.error(container.querySelector('video')!)
    expect(container.querySelector('img')).toBeNull()
  })

  // The hero is in the server HTML: its error event can fire before React listens. play() still tells.
  it('shows the backup when the file had failed before React was there', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new DOMException('no source', 'NotSupportedError'))
    const container = show()
    await act(async () => {})
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/v.webp')
  })
})

describe('BackgroundVideo below the fold', () => {
  it('does not fetch its poster with the page', () => {
    const html = renderToStaticMarkup(<BackgroundVideo src="https://x/v.mp4" fallbackSrc="/v.webp" poster="/p.webp" />)
    expect(html).not.toContain('/p.webp')
  })
})
