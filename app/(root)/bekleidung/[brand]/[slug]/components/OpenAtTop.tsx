'use client'

import { useLayoutEffect } from 'react'

/**
 * For a loading.tsx: scrolls the new page to its top. Next does not do it there, because it first finds
 * the loader's own script in the <head> and gives up. Going back normally shows no
 * loader, because Next still has the page, so the old place stays.
 */
export default function OpenAtTop() {
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  return null
}
