'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { isCurtainFreePath } from '@/lib/pageTransition'

// Runs while the HTML is parsed, so the curtain is gone before the first paint. A page load that
// starts inside the site (menu link, reload, back) is not an arrival. Stores nothing on the device.
const SKIP_UNLESS_ARRIVING = `
var n = performance.getEntriesByType('navigation')[0]
if ((n && n.type !== 'navigate') || document.referrer.indexOf(location.origin + '/') === 0) {
  document.currentScript.previousElementSibling.style.display = 'none'
}`

// Only ever set in the browser (in an effect), so every server render still includes the curtain.
let played = false

/**
 * The brand curtain for arriving on the site. It is pure CSS (`.page-curtain`): it neither waits
 * for JavaScript nor for videos, and clicks inside the site never go through it.
 */
export default function PageTransition() {
  const pathname = usePathname()
  // Decided once: a visit that began on a curtain-free page (checkout, product) never gets one.
  const [show] = useState(() => !played && !isCurtainFreePath(pathname))
  useEffect(() => {
    played = true
  }, [])

  if (!show) return null

  return (
    <>
      <div
        aria-hidden
        suppressHydrationWarning
        className="page-curtain fixed inset-0 z-[10000] flex items-center justify-center bg-enunas-purple motion-reduce:hidden"
      >
        <span className="font-cormorant font-light text-white" style={{ fontSize: 'clamp(3rem, 8vw, 6rem)' }}>
          Enunas
        </span>
      </div>
      <script dangerouslySetInnerHTML={{ __html: SKIP_UNLESS_ARRIVING }} />
    </>
  )
}
