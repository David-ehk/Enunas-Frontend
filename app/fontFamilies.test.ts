// next/font registers the two brand fonts under generated names. CSS that asks for
// 'League Spartan' or 'Cormorant Garamond' by name gets them only on a computer that has them
// installed, and Arial or Georgia everywhere else. The variables set in layout.tsx always work.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi } from 'vitest'

const fonts = vi.hoisted(() => [] as { variable: string; src: { path: string }[]; fallback?: string[] }[])

vi.mock('next/font/local', () => ({
  default: (options: (typeof fonts)[number]) => {
    fonts.push(options)
    return { variable: options.variable }
  },
}))
vi.mock('./globals.css', () => ({}))
vi.mock('./providers', () => ({ PostHogProvider: () => null }))

// global-error.tsx replaces the root layout, so the variables do not exist there.
// design_handoff_cart is a design reference that no page loads.
const WITHOUT_LAYOUT = /global-error\.tsx$|design_handoff_cart/

const sources = ['app', 'components', 'lib'].flatMap(root =>
  readdirSync(join(process.cwd(), root), { recursive: true, encoding: 'utf8' })
    .map(file => join(root, file))
    .filter(file => /\.(tsx?|css)$/.test(file) && !/\.test\.tsx?$/.test(file) && !WITHOUT_LAYOUT.test(file)))

describe('brand fonts', () => {
  it('are never asked for by their plain name', () => {
    // Quoted and followed by , or ; or the closing quote: a font name in CSS, not a word in a comment.
    const byName = /['"](League Spartan|Cormorant Garamond)['"]\s*[,;]/
    expect(sources.length).toBeGreaterThan(100)
    expect(sources.filter(file => byName.test(readFileSync(file, 'utf8')))).toEqual([])
  })

  it('have one definition of each variable, in the layout', async () => {
    await import('./layout')
    for (const { variable } of fonts) {
      const definition = new RegExp(`${variable}\\s*:`)
      expect(sources.filter(file => file.endsWith('.css') && definition.test(readFileSync(file, 'utf8')))).toEqual([])
    }
  })

  it('stay light enough to arrive before anyone reads', async () => {
    await import('./layout')
    const files = fonts.flatMap(font => font.src.map(face => join(process.cwd(), 'app', face.path)))
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) expect(statSync(file).size, file).toBeLessThan(50_000)
    expect(files.reduce((sum, file) => sum + statSync(file).size, 0)).toBeLessThan(150_000)
  })

  it('hold the place of the serif with stand-ins scaled to it, upright and italic', async () => {
    await import('./layout')
    const serif = fonts.find(font => font.variable === '--font-Cormorant-Garamond')
    const css = readFileSync(join(process.cwd(), 'app/globals.css'), 'utf8')
    const faces = [...css.matchAll(/@font-face \{[^}]*\}/g)].map(match => match[0])
    const standIns = (serif?.fallback ?? []).filter(name => name !== 'serif')
    expect(standIns.length).toBeGreaterThan(0)
    for (const name of standIns) for (const style of ['normal', 'italic']) {
      const face = faces.find(f => f.includes(`'${name}'`) && f.includes(`font-style: ${style}`))
      expect(face, `${name} ${style}`).toMatch(/size-adjust: \d+%/)
    }
  })
})
