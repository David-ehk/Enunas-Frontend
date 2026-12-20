const HEADING = 'font-league-spartan text-[11px] font-normal uppercase tracking-[0.18em] text-enunas-gray-medium mb-4'
const BODY = 'font-cormorant text-lg leading-snug text-enunas-gray-dark'
const LINK = 'underline underline-offset-4 transition-colors duration-300 ease-out-quart hover:text-enunas-purple'

/** Service notes at the foot of the product page. */
export default function ServiceStrip() {
  return (
    <section aria-label="Service" className="bg-enunas-off-white px-6 lg:px-12 py-16 md:py-24 text-center">
      <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-8">
        <div>
          <h3 className={HEADING}>Versand</h3>
          <p className={BODY}>Alle Marken auf Enunas liefern ausschließlich innerhalb Deutschlands.</p>
        </div>
        <div>
          <h3 className={HEADING}>Für dich da</h3>
          <a href="mailto:info@enunas.com" className={`${BODY} ${LINK}`}>info@enunas.com</a>
          <p className={`${BODY} mt-1`}>Mo–Sa, 10:00–18:00 Uhr</p>
        </div>
      </div>
    </section>
  )
}
