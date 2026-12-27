'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { isCurtainFreePath, isDropsPath } from '@/lib/pageTransition'

// Runs while the HTML is parsed, so the curtain is gone before the first paint. A page load that
// starts inside the site (menu link, reload, back) is not an arrival. Stores nothing on the device.
// Drops also plays it for a menu link, which loads that page anew.
const skipUnlessArriving = (onDrops: boolean) => `
var n = performance.getEntriesByType('navigation')[0]
if ((n && n.type !== 'navigate')${onDrops ? '' : " || document.referrer.indexOf(location.origin + '/') === 0"}) {
  document.currentScript.previousElementSibling.style.display = 'none'
}`

// Only ever set in the browser (in an effect), so every server render still includes the curtain.
let played = false

function Curtain() {
  return (
    <div
      aria-hidden
      suppressHydrationWarning
      className="page-curtain fixed inset-0 z-[10000] flex items-center justify-center bg-enunas-purple motion-reduce:hidden"
    >
      <span className="font-cormorant font-light text-white" style={{ fontSize: 'clamp(3rem, 8vw, 6rem)' }}>
        Enunas
      </span>
    </div>
  )
}

/**
 * The brand curtain for arriving on the site, and for opening Drops from inside it (the owner's
 * wish). It is pure CSS (`.page-curtain`): it neither waits for JavaScript nor for videos, and no
 * other click inside the site goes through it.
 */
export default function PageTransition() {
  const pathname = usePathname()
  // Decided once: a visit that began on a curtain-free page (checkout, product) never gets one.
  const [arriving] = useState(() => !played && !isCurtainFreePath(pathname))
  const [firstPath] = useState(pathname)
  const [moved, setMoved] = useState(() => played)
  if (!moved && pathname !== firstPath) setMoved(true)
  useEffect(() => {
    played = true
  }, [])

  return (
    <>
      {arriving && (
        <>
          <Curtain />
          <script dangerouslySetInnerHTML={{ __html: skipUnlessArriving(isDropsPath(firstPath)) }} />
        </>
      )}
      {/* Leaving Drops takes it off the page, so it plays again on the next visit there. */}
      {moved && isDropsPath(pathname) && <Curtain />}
    </>
  )
}
