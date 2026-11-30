// A phone that blocks autoplay (e.g. iPhone Low Power Mode) only lets play() through while it
// handles an event that counts as a user gesture. For touch that is the finger lifting
// (touchend / pointerup) or a click, not touchstart or scroll.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, renderHook } from '@testing-library/react'
import { useRobustAutoplay } from './use-robust-autoplay'

let allowed: boolean
let video: HTMLVideoElement
let playing: boolean

function setup(reducedMotion = false) {
  vi.stubGlobal('matchMedia', () => ({
    matches: reducedMotion, addEventListener: () => {}, removeEventListener: () => {},
  }))
  video = document.createElement('video')
  Object.defineProperty(video, 'paused', { get: () => !playing })
  video.play = vi.fn(() => {
    if (!allowed) return Promise.reject(new DOMException('blocked', 'NotAllowedError'))
    playing = true
    return Promise.resolve()
  })
  video.pause = vi.fn(() => { playing = false })
  renderHook(() => useRobustAutoplay({ current: video }))
}

/** Fires an event; `gesture` says whether the phone treats it as permission to play. */
function fire(type: string, gesture: boolean) {
  allowed = gesture
  document.dispatchEvent(new Event(type))
  allowed = false
}

describe('useRobustAutoplay when the phone blocks autoplay', () => {
  beforeEach(() => { allowed = false; playing = false })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it.each(['touchend', 'pointerup'])('starts when the finger lifts (%s)', type => {
    setup()
    fire('touchstart', false)
    fire(type, true)
    expect(playing).toBe(true)
  })

  it('keeps trying after an attempt the phone refused', () => {
    setup()
    fire('touchend', false)
    fire('touchend', true)
    expect(playing).toBe(true)
  })

  it('stays paused on touch when the visitor prefers reduced motion', () => {
    setup(true)
    fire('touchend', true)
    fire('click', true)
    expect(playing).toBe(false)
  })
})
