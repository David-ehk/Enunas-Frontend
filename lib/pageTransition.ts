/** Pages that open without the curtain: the checkout flow and product pages (/bekleidung/[brand]/[slug]). */
export function isCurtainFreePath(pathname: string): boolean {
  return /^\/checkout(\/|$)/.test(pathname) || /^\/bekleidung\/[^/]+\/[^/]+\/?$/.test(pathname)
}

/** Drops opens with the curtain every time, also from inside the site. */
export function isDropsPath(pathname: string): boolean {
  return /^\/drop\/?$/.test(pathname)
}
