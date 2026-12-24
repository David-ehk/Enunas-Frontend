import { useEffect, type RefObject } from 'react'

const START_PATIENCE_MS = 2000
/** play() was refused, or the file cannot be loaded. An AbortError is only an interruption. */
const CANNOT_PLAY = ['NotAllowedError', 'NotSupportedError']

/** False while the first picture is still being downloaded: slow is not refused. */
const couldPlay = (video: HTMLVideoElement) =>
  video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA || video.networkState === HTMLMediaElement.NETWORK_IDLE

/**
 * Background/looping video autoplay, made reliable across browsers:
 *
 * - React sets `muted`/`autoPlay` as DOM attributes, but the browser's autoplay gate checks the
 *   live `.muted` PROPERTY at the exact moment it decides whether to play, and that property
 *   isn't always synced in time during hydration — so the JSX attributes alone can lose the
 *   race. Setting `.muted`/`.defaultMuted` and calling `.play()` imperatively is the fix.
 * - Some mobile browsers (iOS Low Power Mode, Android Data Saver) reject autoplay outright as a
 *   policy decision rather than a buffering one, so a `canplaythrough` retry alone can't unblock
 *   that either — a tap or click anywhere on the page is used as a last-resort kick.
 * - With `pauseOnReducedMotion`, `prefers-reduced-motion` pauses the video instead of forcing
 *   playback, and is re-checked live so a mid-session OS setting change takes effect without a reload.
 * - `enabled` holds everything back until the video has a source to play.
 * - `onBlocked` reports that the browser refused or failed to play (not merely that loading was
 *   interrupted), so the caller can show something that needs no permission. Keep it stable.
 *   Some phones never answer play() at all, so a video that could play and still has not moved
 *   after START_PATIENCE_MS counts as refused too. Only time the visitor could have seen it
 *   counts: Safari itself waits until a video is on screen, and a hidden tab plays nothing.
 */
export function useRobustAutoplay(
  videoRef: RefObject<HTMLVideoElement | null>,
  { enabled = true, pauseOnReducedMotion = true, onBlocked }:
    { enabled?: boolean; pauseOnReducedMotion?: boolean; onBlocked?: () => void } = {},
): void {
  useEffect(() => {
    const video = videoRef.current
    if (!video || !enabled) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const report = (error: unknown) => {
      if (error instanceof DOMException && CANNOT_PLAY.includes(error.name)) onBlocked?.()
    }
    const tryPlay = () => { video.play().catch(report) }

    const sync = () => {
      if (pauseOnReducedMotion && reduced.matches) {
        video.pause()
        return
      }
      video.muted = true
      video.defaultMuted = true
      const playPromise = video.play()
      if (playPromise !== undefined) {
        playPromise.catch(error => {
          report(error)
          video.addEventListener('canplaythrough', tryPlay, { once: true })
        })
      }
    }

    sync()
    reduced.addEventListener('change', sync)

    // Only a finger lifting or a click counts as permission to play. The listeners stay on, so a
    // refused attempt does not use up the next chance. Capture: a stopPropagation can't hide them.
    const resume = () => {
      if (video.paused && !(pauseOnReducedMotion && reduced.matches)) tryPlay()
    }
    const events: Array<keyof DocumentEventMap> = ['touchend', 'pointerup', 'click']
    events.forEach(event => document.addEventListener(event, resume, { capture: true, passive: true }))

    return () => {
      reduced.removeEventListener('change', sync)
      events.forEach(event => document.removeEventListener(event, resume, { capture: true }))
    }
  }, [videoRef, enabled, pauseOnReducedMotion, onBlocked])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !enabled || !onBlocked) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const reportUnlessResting = () => {
      if (!(pauseOnReducedMotion && reduced.matches)) onBlocked()
    }
    let onScreen = false
    let patience: ReturnType<typeof setTimeout> | undefined
    const restartCount = () => {
      clearTimeout(patience)
      if (!onScreen || document.hidden) return
      patience = setTimeout(() => {
        if (video.played.length === 0 && couldPlay(video)) reportUnlessResting()
      }, START_PATIENCE_MS)
    }

    const observer = new IntersectionObserver(entries => {
      onScreen = entries[entries.length - 1].isIntersecting
      restartCount()
    }, { threshold: 0.1 }) // touching the edge of the screen is not being on it
    observer.observe(video)
    const startSignals: Array<keyof HTMLMediaElementEventMap> = ['canplay', 'suspend']
    startSignals.forEach(event => video.addEventListener(event, restartCount))
    document.addEventListener('visibilitychange', restartCount)
    video.addEventListener('error', reportUnlessResting)

    return () => {
      clearTimeout(patience)
      observer.disconnect()
      startSignals.forEach(event => video.removeEventListener(event, restartCount))
      document.removeEventListener('visibilitychange', restartCount)
      video.removeEventListener('error', reportUnlessResting)
    }
  }, [videoRef, enabled, pauseOnReducedMotion, onBlocked])
}
