// The owner's rules for the product video: it moves by itself like a living photo, costs nothing
// before its slide is on screen, and can always be stopped. Only a phone that refuses autoplay,
// or a visitor who asked for less motion, sees the still picture with a small play button.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import ProductVideo from './ProductVideo'

let report: (ratio: number) => void
let refuses: boolean
/** play() is never answered: the picture stands still although nobody said no. */
let hangs: boolean
let playing: boolean

beforeEach(() => {
  refuses = false
  hangs = false
  playing = false
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) {
      report = ratio => act(() => callback(
        [{ isIntersecting: true, intersectionRatio: ratio } as IntersectionObserverEntry], {} as IntersectionObserver))
    }
    observe() {}
    disconnect() {}
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    if (hangs) return new Promise(() => {})
    if (this.error) return Promise.reject(new DOMException('no source', 'NotSupportedError'))
    if (refuses) return Promise.reject(new DOMException('blocked', 'NotAllowedError'))
    playing = true
    this.dispatchEvent(new Event('playing'))
    return Promise.resolve()
  })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    if (playing) this.dispatchEvent(new Event('pause'))
    playing = false
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function show({ reducedMotion = false } = {}) {
  vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion, addEventListener() {}, removeEventListener() {} }))
  const { container } = render(<ProductVideo url="/v.mp4" poster="/p.jpg" productName="Jacke" />)
  return container.querySelector('video')!
}

function setTabHidden(hidden: boolean) {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
}

const stopButton = () => screen.queryByRole('button', { name: 'Video anhalten' })
const startButton = () => screen.queryByRole('button', { name: 'Video abspielen' })

describe('ProductVideo', () => {
  it('downloads nothing while the slide only touches the edge of the screen', () => {
    const video = show()
    report(0)
    expect(video.hasAttribute('src')).toBe(false)
    expect(video.getAttribute('poster')).toBe('/p.jpg')
    expect(playing).toBe(false)
  })

  it('starts muted, looping and without player controls once its slide is shown', () => {
    const video = show()
    report(0.6)
    expect(video.getAttribute('src')).toBe('/v.mp4')
    expect(playing).toBe(true)
    expect(video.muted).toBe(true)
    expect(video.loop).toBe(true)
    expect(video.controls).toBe(false)
    expect(video.hasAttribute('playsinline')).toBe(true)
  })

  it('pauses when it is scrolled away and goes on when it is back', () => {
    show()
    report(1)
    report(0)
    expect(playing).toBe(false)
    report(1)
    expect(playing).toBe(true)
  })

  it('pauses while the tab is hidden', () => {
    show()
    report(1)
    setTabHidden(true)
    expect(playing).toBe(false)
    setTabHidden(false)
    expect(playing).toBe(true)
  })

  it('stays stopped after the visitor stopped it, also after scrolling away and back', () => {
    show()
    report(1)
    fireEvent.click(stopButton()!)
    expect(playing).toBe(false)
    report(0)
    report(1)
    expect(playing).toBe(false)
    fireEvent.click(startButton()!)
    expect(playing).toBe(true)
  })

  it('waits for the button when the visitor prefers reduced motion', () => {
    show({ reducedMotion: true })
    report(1)
    expect(playing).toBe(false)
    fireEvent.click(startButton()!)
    expect(playing).toBe(true)
  })

  it('offers to start when the phone refuses autoplay, on the button and on the picture', async () => {
    refuses = true
    const video = show()
    report(1)
    await act(async () => {})
    expect(startButton()).not.toBeNull()

    refuses = false
    fireEvent.click(video)
    await act(async () => {})
    expect(playing).toBe(true)
    expect(stopButton()).not.toBeNull()

    fireEvent.click(video)
    expect(playing).toBe(true)
  })

  it('offers to start while the phone does not answer, and one tap is enough', () => {
    hangs = true
    show()
    report(1)
    expect(stopButton()).toBeNull()

    hangs = false
    fireEvent.click(startButton()!)
    expect(playing).toBe(true)
    expect(stopButton()).not.toBeNull()
  })

  it('offers to start after the download broke off, and one tap loads it again', () => {
    const video = show()
    report(1)
    let error: object | null = { code: 2 }
    Object.defineProperty(video, 'error', { get: () => error })
    vi.spyOn(video, 'load').mockImplementation(() => { error = null })
    playing = false
    fireEvent.error(video)
    expect(stopButton()).toBeNull()

    fireEvent.click(startButton()!)
    expect(playing).toBe(true)
    expect(stopButton()).not.toBeNull()
  })

  it('does not fetch the whole file for a visitor who prefers reduced motion', () => {
    const video = show({ reducedMotion: true })
    report(1)
    expect(video.getAttribute('preload')).toBe('none')
  })

  it('starts from one tap on the button after a refusal', async () => {
    refuses = true
    show()
    report(1)
    await act(async () => {})
    refuses = false
    fireEvent.click(startButton()!)
    await act(async () => {})
    expect(playing).toBe(true)
    expect(stopButton()).not.toBeNull()
  })
})
