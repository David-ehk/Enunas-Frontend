/** Pages that open without the curtain: the checkout flow and product pages (/bekleidung/[brand]/[slug]). */
export function isCurtainFreePath(pathname: string): boolean {
  return /^\/checkout(\/|$)/.test(pathname) || /^\/bekleidung\/[^/]+\/[^/]+\/?$/.test(pathname)
}
