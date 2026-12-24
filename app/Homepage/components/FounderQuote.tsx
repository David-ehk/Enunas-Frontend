"use client"
import { useScrollAnimation } from '@/hooks/use-scroll-animation'
import { cn } from '@/lib/utils'
import BackgroundVideo from './BackgroundVideo'

const LINES = [
  'F*ck looking ordinary',
  ' you are unique so match it.',
]

const PILL_VIDEO = 'https://5btl2wh3w0.ufs.sh/f/XBXTuU9dmEWbgWz9v5DY2sCI3KldpVznvRO86qSbXHrUaBuL'

export default function FounderQuote() {
  const { ref, isVisible } = useScrollAnimation({ threshold: 0.2 })

  const revealClass = cn(
    'transition-all duration-1200 ease-out-expo',
    isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
  )
  const delay = (ms: number) => ({ transitionDelay: isVisible ? `${ms}ms` : '0ms' })

  return (
    <section
      ref={ref as React.RefObject<HTMLElement>}
      className="relative w-full aspect-video min-h-[440px] sm:min-h-0 overflow-hidden bg-white"
      // Own stacking context, so the text's blend mode only ever sees the video behind it.
      style={{ isolation: 'isolate' }}
    >
      <BackgroundVideo
        src={PILL_VIDEO}
        fallbackSrc="/assets/video-fallback/founder-quote.webp"
        poster="/assets/video-poster/founder-quote.webp"
        pauseOnReducedMotion
        aria-hidden
        className="absolute inset-0 h-full w-full object-cover"
        // Own compositing layer: Safari only blends text over video reliably when both are layers.
        style={{ transform: 'translateZ(0)' }}
      />

      <div
        className="absolute inset-0 flex items-center px-6 lg:px-16 text-white mix-blend-difference"
        style={{ transform: 'translateZ(0)' }}
      >
        <div className="max-w-[1800px] mx-auto w-full">
          <blockquote className="m-0">
            {LINES.map((line, i) => (
              <span
                key={line}
                className={cn(revealClass, 'block font-cormorant font-light italic')}
                style={{
                  ...delay(i * 140),
                  fontSize: 'clamp(2.5rem, 6.4vw, 6rem)',
                  lineHeight: 1.06,
                }}
              >
                {line}
              </span>
            ))}
          </blockquote>

          <div
            className={cn(revealClass, 'flex items-center justify-end mt-12 lg:mt-16')}
            style={delay(LINES.length * 140)}
          >
            <cite className="not-italic font-league-spartan text-[11px] uppercase tracking-[0.22em]">
              David Konan — Gründer &amp; CEO
            </cite>
          </div>
        </div>
      </div>
    </section>
  )
}
