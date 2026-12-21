'use client'

import BackgroundVideo from './BackgroundVideo'

const Subscribe = () => {
  return (
    <section className="w-full h-full ">

        <h2
          className="text-center font-cormorant"
          style={{ fontSize: 'clamp(1.75rem, 7vw, 2.5rem)', fontWeight: 300, letterSpacing: '0.08em', color: '#0A0A0A', lineHeight: 1.15 }}
        >
          Die Welt von Enunas
        </h2>

        {/* Logo */}
        <div className="relative h-[400px] md:h-[450px] lg:h-[400px] overflow-hidden flex items-center justify-center pt-5">
          <BackgroundVideo
            src="https://5btl2wh3w0.ufs.sh/f/XBXTuU9dmEWbAKylyM1QupCLYd3cO7264E8yxM5iFaTvjNgG"
            fallbackSrc="/assets/video-fallback/subscribe.webp"
            className="w-full h-full object-contain"
          />
        </div>

        <p className="text-center font-league-spartan text-xs uppercase tracking-[0.15em] text-enunas-gray-medium">
          Newsletter coming soon
        </p>

      {/* Seo Text C4A47C/f9dc84  */}
      <div className="py-6 sm:py-8 px-6 sm:px-12 text-lg md:text-xl">

        <h4 className="text-center">
          <span className="text-[#370E4D] font-bold">Enunas </span> ist die  Anlaufstelle für neue, innovative Designer im Bereich Luxus- und
  Streetwear. Wir verbinden aufstrebende Kreative mit einer Community, die mehr
  sucht als nur Kleidung – Menschen, die Ausdruck, Identität und Kultur in ihren
  Outfits tragen wollen. Als kuratierter <strong>Marktplatz</strong> und kreatives Movement bietet 
  <span className="text-[#370E4D] font-bold"> Enunas </span> exklusive Pieces, künstlerisches Storytelling und eine Plattform für 
  Designer, die die Zukunft von Mode prägen.  <span className="text-[#370E4D] font-bold">Enunas </span> ist nicht nur ein Shop, 
  sondern ein Ort für Stil, <span className="text-[#A4B7ED]"> Seele </span> und <span className="text-[#C4A47C]">Vision</span>.
        </h4>
      </div>
    </section>
  )
}

export default Subscribe