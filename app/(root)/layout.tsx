import { CartProvider } from '@/app/context/CartContext'
import { AuthProvider } from '@/app/context/AuthContext'
import { WishlistProvider } from '@/app/context/WishlistContext'
import CartSidebar from './cart/components/CartSidebar';
import PageTransition from '@/components/PageTransition';

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div>
      {/* The product loader's sword is often on screen for well under a second, too short to
          fetch it then. Phones and tablets only: large screens show a ring. */}
      {['purple', 'edge'].map(name => (
        <link key={name} rel="preload" as="image" href={`/assets/icons/zeichen-${name}.webp`} media="(max-width: 1023px)" fetchPriority="low" />
      ))}
      <PageTransition />
      <AuthProvider>
        <WishlistProvider>
          <CartProvider>
            {children}
            <CartSidebar />
          </CartProvider>
        </WishlistProvider>
      </AuthProvider>
    </div>
  );
}


