import type { Metadata } from 'next'
import CartFooter from '@/app/(root)/cart/components/CartFooter'
import DropNavbar from './components/navbar'
import MinTimeWrapper from '@/app/Homepage/components/MinTimeWrapper'


export const metadata: Metadata = {
  title: 'Drop Page',
}

export default function DropLayout({ children}: { children: React.ReactNode}) {
  return (
    <div className="bg-black text-white min-h-screen">
     <MinTimeWrapper>
      <DropNavbar />
      {children}
      <CartFooter />
      </MinTimeWrapper> 
    </div>
  )
}