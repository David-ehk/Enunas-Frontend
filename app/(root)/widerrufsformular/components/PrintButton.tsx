'use client'

export default function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="cursor-pointer border border-enunas-purple px-8 py-4 text-sm uppercase tracking-[0.15em] text-enunas-purple transition-colors duration-300 ease-out-expo hover:bg-enunas-purple hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-enunas-purple"
    >
      Drucken
    </button>
  )
}
