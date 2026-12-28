/** Stands in for a homepage product row while the shop has no products yet. */
export default function TooEarlyNotice({ children }: { children: string }) {
  return (
    <div className="px-6 py-20 text-center md:py-28">
      <p className="mb-3 font-cormorant text-[30px] font-light italic leading-tight tracking-[0.01em] text-enunas-black">
        Warte ab, leicht zu früh.
      </p>
      <p className="font-league-spartan text-[11px] uppercase tracking-[0.16em] text-enunas-gray-medium">{children}</p>
    </div>
  )
}
