'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

const watchReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_MOTION)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches

/**
 * The product video as a moving photo in the gallery: muted, looping, playing by itself while its
 * slide is on screen. Not built on BackgroundVideo: that one never stops and starts on any tap,
 * while this one belongs to the visitor, who can stop it (the swipe past it must not restart it).
 */
export default function ProductVideo({ url, poster, productName }: { url: string; poster?: string; productName: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [load, setLoad] = useState(false)
  const [onScreen, setOnScreen] = useState(false)
  // What the visitor asked for; until then the video decides by itself.
  const [choice, setChoice] = useState<'play' | 'stop' | null>(null)
  const reducedMotion = useSyncExternalStore(watchReducedMotion, prefersReducedMotion, () => false)
  const running = choice === null ? !reducedMotion : choice === 'play'

  useEffect(() => {
    const video = ref.current
    if (!video) return
    const observer = new IntersectionObserver(entries => {
      // The slide next to the first photo touches the screen's edge from the start: that is ratio 0.
      const ratio = entries[entries.length - 1].intersectionRatio
      if (ratio > 0) setLoad(true)
      setOnScreen(ratio >= 0.5)
    }, { threshold: [0.01, 0.5] })
    observer.observe(video)
    return () => observer.disconnect()
  }, [])

  const play = useCallback(() => {
    const video = ref.current
    if (!video) return
    // React's `muted` attribute can come too late for the browser's autoplay check.
    video.muted = true
    video.play().catch((error: unknown) => {
      // Battery saver refuses autoplay: back to the still picture, with the button to start it.
      if (error instanceof DOMException && error.name === 'NotAllowedError') setChoice('stop')
    })
  }, [])

  useEffect(() => {
    const video = ref.current
    if (!video || !running || !onScreen) return
    const sync = () => {
      if (document.hidden) video.pause()
      else play()
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      video.pause()
    }
  }, [running, onScreen, play])

  const start = () => {
    // Straight from the tap: the phone only allows it there.
    play()
    setChoice('play')
  }

  return (
    <>
      <video
        ref={ref}
        src={load ? url : undefined}
        poster={poster}
        preload={load ? 'auto' : 'none'}
        muted
        loop
        playsInline
        aria-label={`${productName} - Video`}
        onClick={running ? undefined : start}
        className="w-full h-full object-cover"
      />
      <button
        type="button"
        onClick={running ? () => setChoice('stop') : start}
        aria-label={running ? 'Video anhalten' : 'Video abspielen'}
        className="absolute bottom-6 right-4 z-10 w-8 h-8 rounded-full bg-white/70 backdrop-blur-sm flex items-center justify-center text-enunas-black hover:bg-white/90 transition-colors duration-200 ease-out-expo after:absolute after:-inset-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple"
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden>
          <path d={running ? 'M2 1h2v8H2zM6 1h2v8H6z' : 'M2 .5 9 5 2 9.5z'} />
        </svg>
      </button>
    </>
  )
}
