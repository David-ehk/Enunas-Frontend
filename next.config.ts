import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: '/datenschutzerkl%C3%A4rung',
        destination: '/datenschutzerklaerung',
        permanent: true,
      },
      {
        source: '/datenschutzerklärung',
        destination: '/datenschutzerklaerung',
        permanent: true,
      },
      {
        source: '/about%20us',
        destination: '/ueber-uns',
        permanent: true,
      },

      // ── Legacy WordPress / WooCommerce URLs still in Google's index ──
      // The site moved off WordPress; these paths no longer exist and were 404ing.
      // 308-redirect them to the nearest live equivalent so ranking + backlinks carry over.
      // Note: /cart, /checkout and /account already exist as real routes on the new site
      // and are intentionally NOT redirected here.
      { source: '/home', destination: '/', permanent: true },
      { source: '/blog', destination: '/', permanent: true },
      { source: '/blog/:path*', destination: '/', permanent: true },
      { source: '/sample-page', destination: '/', permanent: true },

      // WordPress feeds
      { source: '/feed', destination: '/', permanent: true },
      { source: '/feed/:path*', destination: '/', permanent: true },
      { source: '/comments/feed', destination: '/', permanent: true },

      // WordPress taxonomy / author archives
      { source: '/category/:slug*', destination: '/bekleidung', permanent: true },
      { source: '/tag/:slug*', destination: '/', permanent: true },
      { source: '/author/:slug*', destination: '/', permanent: true },

      // WooCommerce shop, products and account
      { source: '/shop', destination: '/bekleidung', permanent: true },
      { source: '/shop/:path*', destination: '/bekleidung', permanent: true },
      { source: '/product/:slug*', destination: '/bekleidung', permanent: true },
      { source: '/product-category/:slug*', destination: '/bekleidung', permanent: true },
      { source: '/product-tag/:slug*', destination: '/bekleidung', permanent: true },
      { source: '/my-account', destination: '/account', permanent: true },
      { source: '/my-account/:path*', destination: '/account', permanent: true },

      // Old WordPress core sitemap → the Next.js one
      { source: '/wp-sitemap.xml', destination: '/sitemap.xml', permanent: true },
      { source: '/sitemap_index.xml', destination: '/sitemap.xml', permanent: true },
    ]
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    // Product photo URLs never change their content, so keep the optimised copies for 31 days
    // instead of the 4-hour default: every expiry costs a new transformation and cache write.
    minimumCacheTTL: 2678400,
    remotePatterns: [
      // Only exact hosts: a wildcard lets strangers run their pictures through our image optimiser.
      // ── Our S3 buckets (the S3_BUCKET_* names in the backend's deploy.yml). A CDN in front of
      //    them (MEDIA_CDN_BASE_URL) has to be added here too. ──
      { protocol: "https", hostname: "enunas-clothing-images-926583575598-eu-central-1-an.s3.eu-central-1.amazonaws.com" },
      { protocol: "https", hostname: "enunas-brand-previews-926583575598-eu-central-1-an.s3.eu-central-1.amazonaws.com" },
      { protocol: "https", hostname: "enunas-article-images.s3.eu-central-1.amazonaws.com" },

      // ── Hosts used in real catalogue/marketing copy ──
      { protocol: "https", hostname: "i.imgur.com", pathname: "/VNHRUgU.jpeg" },
      { protocol: "https", hostname: "cdn.rickowens.eu" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "eu.manieredevoir.com" },
      { protocol: "https", hostname: "www.manieredevoir.com" },
      { protocol: "https", hostname: "www.viviennewestwood.com" },
      { protocol: "https", hostname: "5btl2wh3w0.ufs.sh" },
    ],
  },
};

export default nextConfig;
