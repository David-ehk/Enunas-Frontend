// The videos at the top of a page are no longer waited for, so each shows a still until it plays.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import Hero from '../Homepage/components/Hero'
import UeberUnsPage from './ueber-uns/page'

const exists = (url: string) => existsSync(join(process.cwd(), 'public', url))

describe('stills for the videos at the top of a page', () => {
  it('puts a small still on the homepage hero in the server HTML', () => {
    const poster = /<video[^>]*\sposter="([^"]+)"/.exec(renderToStaticMarkup(<Hero />))?.[1]
    expect(poster).toBeDefined()
    expect(exists(poster!)).toBe(true)
    // It loads alongside the hero video, so it must not take noticeable bandwidth from it.
    expect(statSync(join(process.cwd(), 'public', poster!)).size).toBeLessThan(60_000)
  })

  it('downloads nothing of the large about film before the visitor starts it, only its still', () => {
    const film = /<video[^>]*\scontrols[^>]*>/.exec(renderToStaticMarkup(<UeberUnsPage />))?.[0]
    expect(film).toContain('preload="none"')
    const poster = /\sposter="([^"]+)"/.exec(film!)?.[1]
    expect(poster).toBeDefined()
    expect(exists(poster!)).toBe(true)
  })

  it.each([
    ['app/(root)/drop/components/ComingSoonNewsletter.tsx', '/assets/video-poster/drop.webp'],  ])('%s shows one', (file, still) => {
    expect(readFileSync(join(process.cwd(), file), 'utf8')).toContain(`poster="${still}"`)
    expect(exists(still)).toBe(true)
  })
})
