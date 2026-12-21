import Image from 'next/image'

export default function Loading() {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center" role="status">
      <span className="sr-only">Produkt wird geladen</span>
      <div className="relative h-24 w-[46px]">
        {/* unoptimized: a loader must not wait for the image optimiser. */}
        <Image src="/assets/icons/zeichen-purple.webp" alt="" fill priority unoptimized />
        <div className="zeichen-glow absolute inset-0" aria-hidden>
          <div className="zeichen-mask absolute inset-0 overflow-hidden">
            <div className="zeichen-glint absolute inset-0" />
          </div>
        </div>
      </div>
    </div>
  )
}
