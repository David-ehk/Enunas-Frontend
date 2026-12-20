import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

// Going from one brand's product to another replaces the [brand] segment. Without a loading
// screen on that level the page is empty while it loads, and the footer jumps into view.
describe('product page loading screen', () => {
  it.each(['[brand]', '[brand]/[slug]'])('exists for %s', segment => {
    expect(existsSync(join(process.cwd(), 'app/(root)/bekleidung', segment, 'loading.tsx'))).toBe(true)
  })
})
