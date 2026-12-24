import BackgroundVideo from './BackgroundVideo'

const Hero = () => {
  return (
    <section id="home" className="w-full min-h-screen relative">
      {/* The clip opens with 0.44 s of black. Starting behind it, the first picture is the poster. */}
      <BackgroundVideo
        src="https://5btl2wh3w0.ufs.sh/f/XBXTuU9dmEWb5ezDfSckFBwi6nOgty0VquJsRoKMNzL9PZxC#t=0.44"
        fallbackSrc="/assets/video-fallback/hero.webp"
        fallbackPortraitSrc="/assets/video-fallback/hero-portrait.webp"
        priority
        poster="/assets/video-poster/hero.webp"
        className="w-full h-screen object-cover"
      />

      {/* Subtle gradient at bottom */}
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/20 to-transparent pointer-events-none" />

      
    </section>
  )
}

export default Hero
