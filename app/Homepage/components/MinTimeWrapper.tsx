'use client'
import { ReactNode } from 'react'

// The old timed "Enunas" splash is gone and content renders immediately. The curtain
// (components/PageTransition) only plays when someone arrives on the site.
export default function MinTimeWrapper({
  navbar,
  children,
  footer
}: {
  navbar?: ReactNode
  children: React.ReactNode
  footer?: ReactNode
}) {
  return (
    <>
      {navbar}
      {children}
      {footer}
    </>
  )
}
