'use client'

import { useCallback, useEffect, useRef, useState, type VideoHTMLAttributes } from 'react'
import { useRobustAutoplay } from '@/hooks/use-robust-autoplay'

type Props = Pick<VideoHTMLAttributes<HTMLVideoElement>, 'className' | 'style' | 'aria-hidden' | 'poster'> & {
  src: string
  /** The same clip as an animated image, for phones that refuse to autoplay video. */
  fallbackSrc: string
  /** Above the fold only: downloads from the server HTML on. Everything else waits until it is
   *  nearly on screen, so it cannot take bandwidth from the video the visitor is looking at. */
  priority?: boolean
  pauseOnReducedMotion?: boolean
}

/**
 * The one muted, looping video of the homepage. Loading and autoplay are decided here and
 * nowhere else; homepageVideos.test.tsx fails if a section renders its own <video>.
 */
export default function BackgroundVideo({ src, fallbackSrc, priority = false, pauseOnReducedMotion = false, ...rest }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  const [near, setNear] = useState(false)
  const load = priority || near
  const [blocked, setBlocked] = useState(false)
  const showFallback = useCallback(() => setBlocked(true), [])

  useEffect(() => {
    const video = ref.current
    if (priority || !video) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setNear(true)
        observer.disconnect()
      }
    }, { rootMargin: '600px 0px' })
    observer.observe(video)
    return () => observer.disconnect()
  }, [priority])

  useRobustAutoplay(ref, { enabled: load && !blocked, pauseOnReducedMotion, onBlocked: showFallback })

  if (blocked) {
    // A plain <img>: next/image would not keep the animation without opting out of everything it does.
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...rest} src={fallbackSrc} alt="" />
  }

  return (
    <video
      {...rest}
      ref={ref}
      src={load ? src : undefined}
      preload={load ? 'auto' : 'none'}
      autoPlay
      loop
      muted
      playsInline
    />
  )
}
