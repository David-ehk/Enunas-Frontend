'use client'

import { useEffect, useRef } from 'react'

export default function ComingSoonNewsletter() {
  const videoRef = useRef<HTMLVideoElement>(null)

  // Same autoplay robustness as the homepage Subscribe section: relying on the
  // JSX autoPlay/muted attributes alone can lose the race with hydration, and
  // some mobile browsers reject autoplay as a policy decision rather than a
  // buffering one — the first touch/click/scroll anywhere is used as a
  // last-resort kick.
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.muted = true
    video.defaultMuted = true
    const playPromise = video.play()
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        const retry = () => { video.play().catch(() => {}) }
        video.addEventListener('canplaythrough', retry, { once: true })
      })
    }
    const tryPlay = () => { video.play().catch(() => {}) }
    const events: Array<keyof DocumentEventMap> = ['touchstart', 'pointerdown', 'click', 'scroll']
    events.forEach(event => document.addEventListener(event, tryPlay, { once: true, passive: true }))
    return () => {
      events.forEach(event => document.removeEventListener(event, tryPlay))
    }
  }, [])

  const lbl = (opacity = 0.35) => ({
    fontSize: 9 as const, letterSpacing: '0.28em',
    textTransform: 'uppercase' as const,
    color: `rgba(245,245,240,${opacity})`, margin: 0,
  })

  return (
    <div style={{ background: '#080808', color: '#F5F5F0', fontFamily: 'var(--font-league-spartan)', minHeight: '100vh' }}>
      <section style={{ position: 'relative', minHeight: '100vh', overflow: 'hidden', display: 'flex', alignItems: 'center' }}>
        <video
          ref={videoRef}
          src="https://5btl2wh3w0.ufs.sh/f/XBXTuU9dmEWb2WGqVP7isC1V3ItrQiuhO5KGRm6Ue0BLyTDl"
          poster="/assets/video-poster/drop.webp"
          autoPlay loop muted playsInline
          style={{
            position: 'absolute', inset: 0, width: '100%', height: '100%',
            objectFit: 'cover', objectPosition: 'center 30%',
            filter: 'brightness(0.32)',
          }}
        />
        <div style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(105deg, rgba(8,8,8,0.92) 0%, rgba(8,8,8,0.55) 55%, rgba(8,8,8,0.3) 100%)',
        }} />
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.06)' }} />

        <div style={{
          position: 'relative', width: '100%', maxWidth: 640,
          margin: '0 auto', padding: '96px clamp(20px, 6vw, 72px)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
        }}>
          <p style={{ ...lbl(0.4), marginBottom: 22, letterSpacing: '0.36em' }}>Enunas Drops</p>

          <h1 style={{
            fontFamily: 'var(--font-Cormorant-Garamond)',
            fontSize: 'clamp(2.5rem, 9vw, 5rem)', fontWeight: 300, fontStyle: 'italic',
            lineHeight: 0.95, letterSpacing: '-0.01em',
            color: '#F5F5F0', margin: '0 0 22px', whiteSpace: 'pre-line',
          }}>{'The Drops\nAre Coming'}</h1>

          <p style={{
            fontSize: 13, lineHeight: 1.7, fontWeight: 300,
            color: 'rgba(245,245,240,0.5)', letterSpacing: '0.02em',
            margin: 0, maxWidth: 440,
          }}>
            Limited-edition collaborative releases. Bald verfügbar.
          </p>
        </div>
      </section>
    </div>
  )
}
