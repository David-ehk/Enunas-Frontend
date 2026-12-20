'use client'

import Link from 'next/link'
import CheckoutNavbar from './components/CheckoutNavbar'
import CartFooter from './components/CartFooter'
import { useCart } from '@/app/context/CartContext'
import CartHeader from './components/CartHeader'
import CartItemRow from './components/CartItemRow'
import CartSummary from './components/CartSummary'
import EmptyCart from './components/EmptyCart'
import CartSimilarProducts from './components/CartSimilarProducts'
import CartUpsell from './components/CartUpsell'

export default function CartPage() {
  const { cartItems, itemCount, totalPrice, clearCart } = useCart()

  if (cartItems.length === 0) {
    return (
      <>
        <CheckoutNavbar />
        <div className="min-h-screen bg-white pb-20 px-4 sm:px-8 lg:px-16" style={{ paddingTop: '42px' }}>
          <EmptyCart />
        </div>
        <CartFooter />
      </>
    )
  }

  return (
    <>
      <CheckoutNavbar />

      <div className="min-h-screen lg:min-h-0 bg-white pb-8 md:pb-20 lg:pb-12 px-4 sm:px-8 lg:px-16" style={{ paddingTop: '74px' }}>
        <div className="max-w-[1440px] mx-auto">
          <CartHeader itemCount={itemCount} />


          <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-10 lg:gap-14 items-start">
            <section aria-label="Warenkorb Artikel">
              {cartItems.map((item) => (
                <CartItemRow key={item.id} item={item} />
              ))}

              <CartUpsell />

              <div className="flex flex-col items-center gap-4 pt-8 sm:flex-row-reverse sm:justify-between">
                <Link
                  href="/bekleidung"
                  className="group flex w-full sm:w-auto items-center justify-center gap-3 border border-enunas-purple px-8 py-3.5 font-cormorant text-[18px] tracking-[0.06em] text-enunas-purple transition-colors duration-300 ease-out-expo hover:bg-enunas-purple hover:text-white"
                >
                  Weiter einkaufen
                  <span aria-hidden className="transition-transform duration-300 ease-out-expo group-hover:translate-x-1 motion-reduce:transition-none">→</span>
                </Link>
                <button
                  onClick={clearCart}
                  className="py-2 font-cormorant italic text-[16px] text-enunas-gray-medium underline underline-offset-4 decoration-enunas-gray-light cursor-pointer transition-colors duration-300 ease-out-expo hover:text-enunas-error"
                >
                  Warenkorb leeren
                </button>
              </div>
            </section>

            <CartSummary subtotal={totalPrice} items={cartItems} />
          </div>
        </div>
      </div>

      <CartSimilarProducts />

      <CartFooter />
    </>
  )
}
