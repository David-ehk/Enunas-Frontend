import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import Subscribe from './Subscribe'

// The newsletter sign-up is gone (no backend), but the logo video and brand text stay on the homepage.
describe('homepage brand block', () => {
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(<Subscribe />)

  it('shows the logo video and the brand text', () => {
    expect(host.querySelector('video')).not.toBeNull()
    expect(host.textContent).toContain('Anlaufstelle für neue, innovative Designer')
  })

  it('has a headline above the logo video', () => {
    const headline = host.querySelector('h2')
    expect(headline?.textContent).toBe('Die Welt von Enunas')
    const video = host.querySelector('video')!
    expect(headline!.compareDocumentPosition(video) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('has no newsletter sign-up', () => {
    expect(host.querySelector('form, input')).toBeNull()
    expect(host.textContent).not.toMatch(/newsletter/i)
  })

  it('is on the homepage', () => {
    const page = readFileSync(join(process.cwd(), 'app/(root)/page.tsx'), 'utf8')
    expect(page).toContain('<Subscribe />')
  })
})
