import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { PostHogProvider } from "./providers";

// One variable file per style holds every weight, cut down to the Latin letters, punctuation and
// currency signs the shop uses (SIL Open Font License, see fonts/OFL-*.txt).
const LeagueSpartan = localFont({
  src: [{ path: './fonts/LeagueSpartan-Variable.woff2', weight: '100 900', style: 'normal' }],
  variable: "--font-league-spartan",
  fallback: ['League Stand-in Android', 'sans-serif'],
  preload: false
})

const CormorantGaramond = localFont({
  src: [
    { path: './fonts/CormorantGaramond-Variable.woff2', weight: '300 700', style: 'normal' },
    { path: './fonts/CormorantGaramond-ItalicVariable.woff2', weight: '300 700', style: 'italic' }
  ],
  variable: "--font-Cormorant-Garamond",
  // Next.js would use Arial, or one width for upright and italic; globals.css has the right ones.
  adjustFontFallback: false,
  fallback: ['Cormorant Stand-in', 'Cormorant Stand-in Android', 'serif'],
  // Both families: preloading every font file held back the homepage hero video (see layout.test.ts).
  preload: false
})

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://enunas.com';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Enunas — Premium Fashion & Streetwear',
    template: '%s · Enunas',
  },
  description: 'Der kuratierte Marktplatz für Designer- und Streetwear. Entdecke exklusive Mode von aufstrebenden Marken.',
  applicationName: 'Enunas',
  openGraph: {
    type: 'website',
    locale: 'de_DE',
    siteName: 'Enunas',
    url: siteUrl,
    title: 'Enunas — Premium Fashion & Streetwear',
    description: 'Der kuratierte Marktplatz für Designer- und Streetwear.',
    images: [{ url: '/og-image.jpg', width: 1200, height: 630, alt: 'Enunas' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Enunas — Premium Fashion & Streetwear',
    description: 'Der kuratierte Marktplatz für Designer- und Streetwear.',
    images: ['/og-image.jpg'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de" className="overflow-x-clip">
      <body className={`${LeagueSpartan.variable} ${CormorantGaramond.variable} w-full`}>
        <PostHogProvider>
          {children}
        </PostHogProvider>
      </body>
    </html>
  );
}
