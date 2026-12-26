import { expect, it } from 'vitest'
import { hasRemoteMatch } from 'next/dist/shared/lib/match-remote-pattern'
import nextConfig from './next.config'

const allowed = (url: string) => hasRemoteMatch([], nextConfig.images?.remotePatterns ?? [], new URL(url))

// A stranger could let our image optimiser convert any picture of an allowed host, at our cost.
it.each([
  'https://enunas-clothing-images-926583575598-eu-central-1-an.s3.eu-central-1.amazonaws.com/products/1/images/a.jpg',
  'https://enunas-brand-previews-926583575598-eu-central-1-an.s3.eu-central-1.amazonaws.com/brands/1/logo/a.png',
  'https://enunas-article-images.s3.eu-central-1.amazonaws.com/articles/a.jpg',
  'https://5btl2wh3w0.ufs.sh/f/abc',
  'https://i.imgur.com/VNHRUgU.jpeg',
])('optimises our own picture %s', url => { expect(allowed(url)).toBe(true) })

it.each([
  'https://stranger.s3.eu-central-1.amazonaws.com/a.jpg',
  'https://d111.cloudfront.net/a.jpg',
  'https://stranger.ufs.sh/f/abc',
  'https://i.imgur.com/stranger.jpeg',
])('refuses the picture of a stranger %s', url => { expect(allowed(url)).toBe(false) })
