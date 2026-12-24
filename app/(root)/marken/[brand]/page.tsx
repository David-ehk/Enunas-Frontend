import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import BrandPageContent from '../components/BrandPageContent'
import { publicBrandApi } from '@/lib/api'

export default async function BrandPage({ params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params
  // null is a clear "no such brand"; when the backend cannot answer, the page still opens.
  const known = await publicBrandApi.getBySlug(decodeURIComponent(brand)).catch(() => undefined)
  if (known === null) notFound()
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <BrandPageContent />
    </Suspense>
  )
}
