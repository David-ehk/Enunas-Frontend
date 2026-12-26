'use client'
import { createContext, useContext, useState, ReactNode, useEffect, useRef } from 'react'
import { trackAddToCart } from '@/lib/analyticsEvents'
import { cartItemCount, cartTotal, addItem, mergeSameListing, updateQty, removeItem } from '@/lib/cart-logic'

// Cart Item Type
export interface CartItem {
  id: string
  productId: string
  name: string
  brand: string
  price: number
  currency: string
  size: string
  color?: {
    id: string
    name: string
    hex: string
  }
  image: string
  quantity: number
  defaultListingId?: string
  /** Live stock for this exact variant at add time. Undefined means unknown — no clamp applies. */
  stockQuantity?: number
  productPath?: string
}

interface CartContextType {
  // Cart State
  isCartOpen: boolean
  cartItems: CartItem[]
  
  // Cart Actions
  openCart: () => void
  closeCart: () => void
  toggleCart: () => void
  
  // Item Actions
  addToCart: (item: Omit<CartItem, 'id' | 'quantity'>) => void
  removeFromCart: (itemId: string) => void
  updateQuantity: (itemId: string, quantity: number) => void
  clearCart: () => void
  
  // Computed Values
  itemCount: number
  totalPrice: number
}

const CartContext = createContext<CartContextType | undefined>(undefined)

export function CartProvider({ children }: { children: ReactNode }) {
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [cartItems, setCartItems] = useState<CartItem[]>([]) // ← Diese Zeile war wichtig!

  // Cart Actions
  const openCart = () => setIsCartOpen(true)
  const closeCart = () => setIsCartOpen(false)
  const toggleCart = () => setIsCartOpen(prev => !prev)

  // Guard so the persist effect doesn't clobber storage with the initial empty array
  // before the cart has been hydrated from localStorage on mount.
  const hydrated = useRef(false)

  // ✅ localStorage: Beim Start laden
  useEffect(() => {
    const saved = localStorage.getItem('cart')
    if (saved) {
      try {
        // Hydrate the cart from localStorage on mount (external state -> React).
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCartItems(mergeSameListing(JSON.parse(saved)))
      } catch (error) {
        console.error('Fehler beim Laden des Carts:', error)
      }
    }
    hydrated.current = true
  }, [])

  // ✅ localStorage: Bei Änderung speichern — always persist (incl. the empty array, so
  // removing the last item actually clears storage instead of leaving a stale cart).
  useEffect(() => {
    if (!hydrated.current) return
    localStorage.setItem('cart', JSON.stringify(cartItems))
  }, [cartItems])

  // Add Item to Cart
  const addToCart = (item: Omit<CartItem, 'id' | 'quantity'>) => {
    setCartItems(prev => addItem(prev, item))
    trackAddToCart(item)
  }

  // Remove Item
  const removeFromCart = (itemId: string) => {
    setCartItems(prev => removeItem(prev, itemId))
  }

  // Update Quantity
  const updateQuantity = (itemId: string, quantity: number) => {
    setCartItems(prev => updateQty(prev, itemId, quantity))
  }

  // Clear Cart
  const clearCart = () => {
    setCartItems([])
    localStorage.removeItem('cart')
  }

  // Computed Values
  const itemCount = cartItemCount(cartItems)
  const totalPrice = cartTotal(cartItems)

  return (
    <CartContext.Provider
      value={{
        isCartOpen,
        cartItems,
        openCart,
        closeCart,
        toggleCart,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        itemCount,
        totalPrice,
      }}
    >
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) {
    throw new Error('useCart muss innerhalb von CartProvider verwendet werden')
  }
  return context
}