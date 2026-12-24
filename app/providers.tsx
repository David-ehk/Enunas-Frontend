'use client'

import posthog from 'posthog-js'
import { PostHogProvider as PHProvider, usePostHog } from 'posthog-js/react'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { withoutPersonalData } from '@/lib/analyticsUrl'

function PostHogPageView() {
  const pathname = usePathname()
  const ph = usePostHog()

  useEffect(() => {
    if (pathname && ph) {
      ph.capture('$pageview', { '$current_url': window.origin + pathname })
    }
  }, [pathname, ph])

  return null
}

// Cookieless analytics: `persistence: 'memory'` keeps no cookies and leaves nothing in localStorage
// (at start the library writes a test key and removes it at once; it has no option against that), so no consent banner is required under TTDSG/GDPR for basic pageview/funnel
// measurement. Trade-off: no cross-session identity. Do NOT add cookie-setting persistence or
// third-party tags here. Runs at import, not in an effect: child effects would capture too early.
if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_POSTHOG_KEY) {
  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    ui_host: 'https://eu.posthog.com',
    capture_pageview: false,
    capture_pageleave: true,
    persistence: 'memory',
    disable_session_recording: true,
    // Clicked texts can hold names or order numbers; the privacy policy lists every event we send.
    autocapture: false,
    save_campaign_params: false,
    before_send: withoutPersonalData,
    // Requests that are no events skip before_send: /flags/ would carry the full start address. This
    // also stops the remote config, so the PostHog dashboard cannot switch on surveys, heatmaps,
    // recordings or web vitals. We use no feature flags.
    advanced_disable_flags: true,
  })
}

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  return (
    <PHProvider client={posthog}>
      <PostHogPageView />
      {children}
    </PHProvider>
  )
}
