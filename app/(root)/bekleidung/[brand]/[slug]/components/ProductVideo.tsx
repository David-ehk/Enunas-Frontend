'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

const watchReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_MOTION)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches

function play(video: HTMLVideoElement) {
  // A video whose download failed stays dead until it is loaded again.
  if (video.error) video.load()
  // React's `muted` attribute can come too late for the browser's autoplay check.
  video.muted = true
  // Refused (battery saver), failed or interrupted: the button already shows that it is not playing.
  video.play().catch(() => {})
}

/**
 * The product video as a moving photo in the gallery: muted, looping, playing by itself while its
 * slide is on screen. Not built on BackgroundVideo: that one never stops and starts on any tap,
 * while this one belongs to the visitor, who can stop it (the swipe past it must not restart it).
 */
export default function ProductVideo({ url, poster, productName }: { url: string; poster?: string; productName: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [load, setLoad] = useState(false)
  const [onScreen, setOnScreen] = useState(false)
  // What the video really does, from its own events: play() can be refused, fail or never answer.
  const [playing, setPlaying] = useState(false)
  // null until the visitor used the button.
  const [stoppedByVisitor, setStoppedByVisitor] = useState<boolean | null>(null)
  const reducedMotion = useSyncExternalStore(watchReducedMotion, prefersReducedMotion, () => false)
  const resting = stoppedByVisitor ?? reducedMotion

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

  useEffect(() => {
    const video = ref.current
    if (!video || resting || !onScreen) return
    const sync = () => {
      if (document.hidden) video.pause()
      else play(video)
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      video.pause()
    }
  }, [resting, onScreen])

  const toggle = () => {
    const video = ref.current
    if (!video) return
    // Straight from the tap: the phone only allows play() there.
    if (playing) video.pause()
    else play(video)
    setStoppedByVisitor(playing)
  }

  return (
    <>
      <video
        ref={ref}
        src={load ? url : undefined}
        poster={poster}
        preload={load && !resting ? 'auto' : 'none'}
        muted
        loop
        playsInline
        aria-label={`${productName} - Video`}
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setPlaying(false)}
        onClick={playing ? undefined : toggle}
        className="w-full h-full object-cover"
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Video anhalten' : 'Video abspielen'}
        className="absolute bottom-6 right-4 z-10 w-8 h-8 rounded-full bg-white/70 backdrop-blur-sm flex items-center justify-center text-enunas-black hover:bg-white/90 transition-colors duration-200 ease-out-expo after:absolute after:-inset-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple"
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden>
          <path d={playing ? 'M2 1h2v8H2zM6 1h2v8H6z' : 'M2 .5 9 5 2 9.5z'} />
        </svg>
      </button>
    </>
  )
}
