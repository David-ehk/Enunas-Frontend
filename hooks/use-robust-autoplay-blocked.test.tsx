// Some phones do not refuse autoplay, they just never start: play() stays open forever or the
// download is put to sleep. The caller must hear about that too, or the page shows a dead picture.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, renderHook } from '@testing-library/react'
import { useRobustAutoplay } from './use-robust-autoplay'

const IDLE = 1, LOADING = 2
const HAVE_NOTHING = 0, HAVE_FUTURE_DATA = 3

let video: HTMLVideoElement
/** Scrolls the video in or out of the screen; it starts on screen unless a test says otherwise. */
let setOnScreen: (isIntersecting: boolean) => void
const onBlocked = vi.fn()

function setup(
  { shown = false, onScreen = true, ...state }: { readyState: number; networkState: number; shown?: boolean; onScreen?: boolean },
  reducedMotion = false,
) {
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) {
      setOnScreen = isIntersecting => callback([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver)
    }
    observe() { setOnScreen(onScreen) }
    disconnect() {}
  })
  vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion, addEventListener() {}, removeEventListener() {} }))
  video = document.createElement('video')
  for (const [key, value] of Object.entries({ played: { length: shown ? 1 : 0 }, ...state })) {
    Object.defineProperty(video, key, { value, configurable: true })
  }
  video.play = vi.fn(() => new Promise<void>(() => {}))
  video.pause = vi.fn()
  return renderHook(() => useRobustAutoplay({ current: video }, { onBlocked }))
}

describe('useRobustAutoplay when the video silently does not start', () => {
  beforeEach(() => { vi.useFakeTimers(); onBlocked.mockClear() })
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('reports a video that could play but does not', () => {
    setup({ readyState: HAVE_FUTURE_DATA, networkState: LOADING })
    vi.advanceTimersByTime(5000)
    expect(onBlocked).toHaveBeenCalledTimes(1)
  })

  it('reports a download the browser put to sleep before the first picture', () => {
    setup({ readyState: HAVE_NOTHING, networkState: LOADING })
    Object.defineProperty(video, 'networkState', { value: IDLE })
    video.dispatchEvent(new Event('suspend'))
    vi.advanceTimersByTime(5000)
    expect(onBlocked).toHaveBeenCalledTimes(1)
  })

  it('has patience with a slow connection', () => {
    setup({ readyState: HAVE_NOTHING, networkState: LOADING })
    vi.advanceTimersByTime(60_000)
    expect(onBlocked).not.toHaveBeenCalled()
  })

  it('leaves a playing video alone', () => {
    setup({ readyState: HAVE_FUTURE_DATA, networkState: IDLE, shown: true })
    vi.advanceTimersByTime(5000)
    expect(onBlocked).not.toHaveBeenCalled()
  })

  it('leaves a video alone that waits in a hidden tab', () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    setup({ readyState: HAVE_FUTURE_DATA, networkState: IDLE })
    vi.advanceTimersByTime(5000)
    expect(onBlocked).not.toHaveBeenCalled()
  })

  it('leaves a video alone that waits below the screen, and gives it the full time once it is seen', () => {
    setup({ readyState: HAVE_FUTURE_DATA, networkState: IDLE, onScreen: false })
    vi.advanceTimersByTime(60_000)
    expect(onBlocked).not.toHaveBeenCalled()

    setOnScreen(true)
    vi.advanceTimersByTime(1900)
    expect(onBlocked).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(onBlocked).toHaveBeenCalledTimes(1)
  })

  it('stops counting when the video is scrolled away', () => {
    setup({ readyState: HAVE_FUTURE_DATA, networkState: IDLE })
    vi.advanceTimersByTime(1000)
    setOnScreen(false)
    vi.advanceTimersByTime(60_000)
    expect(onBlocked).not.toHaveBeenCalled()
  })

  it('checks again when the visitor comes back to a tab that was hidden', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    setup({ readyState: HAVE_FUTURE_DATA, networkState: IDLE })
    vi.advanceTimersByTime(5000)
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(1900)
    expect(onBlocked).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(onBlocked).toHaveBeenCalledTimes(1)
  })

  it('leaves a video alone that rests for reduced motion', () => {
    setup({ readyState: HAVE_FUTURE_DATA, networkState: IDLE }, true)
    vi.advanceTimersByTime(5000)
    expect(onBlocked).not.toHaveBeenCalled()
  })
})
