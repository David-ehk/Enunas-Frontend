import Image from 'next/image'
import OpenAtTop from './components/OpenAtTop'

export default function Loading() {
  return (
    // Fixed under the navbar so the layout's footer, which renders right away beneath this, stays covered.
    <div className="fixed inset-x-0 top-[54px] sm:top-[70px] z-40 h-[100svh] max-lg:pb-[16svh] bg-white flex items-center justify-center" role="status">
      <OpenAtTop />
      <span className="sr-only">Produkt wird geladen</span>
      {/* Large screens: the plain ring. */}
      <div className="hidden lg:block w-8 h-8 border-2 border-enunas-gray-light border-t-enunas-purple rounded-full animate-spin" />
      <div className="relative h-28 w-[53px] lg:hidden">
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
