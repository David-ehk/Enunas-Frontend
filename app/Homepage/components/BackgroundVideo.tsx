'use client'

import { useCallback, useEffect, useRef, useState, type VideoHTMLAttributes } from 'react'
import { useRobustAutoplay } from '@/hooks/use-robust-autoplay'

type Props = Pick<VideoHTMLAttributes<HTMLVideoElement>, 'className' | 'style' | 'aria-hidden' | 'poster'> & {
  src: string
  /** The same clip as an animated image, for phones that refuse to autoplay video. */
  fallbackSrc: string
  /** That image cut to 3:4, for upright screens: a wide clip filling a phone loses most of its width. */
  fallbackPortraitSrc?: string
  /** Above the fold only: downloads from the server HTML on. Everything else waits until it is
   *  nearly on screen, so it cannot take bandwidth from the video the visitor is looking at. */
  priority?: boolean
  pauseOnReducedMotion?: boolean
}

/**
 * The one muted, looping video of the homepage. Loading and autoplay are decided here and
 * nowhere else; homepageVideos.test.tsx fails if a section renders its own <video>.
 */
export default function BackgroundVideo({ src, fallbackSrc, fallbackPortraitSrc, priority = false, pauseOnReducedMotion = false, poster, ...rest }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  const [near, setNear] = useState(false)
  const load = priority || near
  const [blocked, setBlocked] = useState(false)
  const showFallback = useCallback(() => {
    // Taking a <video> off the page does not stop its download, which would slow the backup down.
    ref.current?.removeAttribute('src')
    ref.current?.load()
    setBlocked(true)
  }, [])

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
    // The poster stays behind it: the animation is a large file and may take seconds to appear.
    const still = poster && { backgroundImage: `url(${poster})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    // A plain <img>: next/image would not keep the animation without opting out of everything it does.
    return (
      <picture className="contents">
        {fallbackPortraitSrc && <source srcSet={fallbackPortraitSrc} media="(max-aspect-ratio: 3/4)" />}
        <img {...rest} style={{ ...rest.style, ...still }} src={fallbackSrc} alt="" fetchPriority={priority ? 'high' : 'auto'} />
      </picture>
    )
  }

  return (
    <video
      {...rest}
      ref={ref}
      poster={load ? poster : undefined}
      src={load ? src : undefined}
      preload={load ? 'auto' : 'none'}
      autoPlay
      loop
      muted
      playsInline
    />
  )
}
