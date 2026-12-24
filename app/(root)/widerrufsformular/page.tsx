import type { Metadata } from 'next'
import Link from 'next/link'
import { LEGAL_LINKS } from '@/lib/legal/seller'
import { MODEL_FORM } from '@/lib/legal/withdrawalInstruction'
import PrintButton from './components/PrintButton'

export const metadata: Metadata = { title: 'Muster-Widerrufsformular | Enunas' }

// No navigation or footer: this page is made to be printed on one sheet.
export default function WiderrufsformularPage() {
  return (
    <main className="min-h-screen bg-white font-league-spartan text-enunas-black">
      <div className="mx-auto max-w-[760px] px-6 py-12 print:max-w-none print:px-0 print:py-0">
        <div className="mb-12 flex flex-wrap items-center justify-between gap-6 print:hidden">
          <Link
            href={LEGAL_LINKS.withdrawalInstruction}
            className="text-[13px] text-enunas-purple underline underline-offset-4 transition-opacity duration-300 ease-out-expo hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-enunas-purple"
          >
            Zur Widerrufsbelehrung
          </Link>
          <PrintButton />
        </div>
        <h1 lang="de" className="m-0 mb-6 hyphens-auto break-words font-cormorant text-[34px] font-light leading-[1.1] sm:text-[44px]">
          {MODEL_FORM.title}
        </h1>
        <p className="m-0 mb-8 text-[15px] leading-[1.7]">{MODEL_FORM.intro}</p>
        <p className="m-0 mb-8 text-[15px] leading-[1.7]">– {MODEL_FORM.to}</p>
        {MODEL_FORM.fields.map((field, i) => (
          <div key={field} className="mb-6 break-inside-avoid">
            <p className="m-0 text-[15px] leading-[1.7]">– {field}</p>
            {/* Room to write: more lines for the goods than for the rest. */}
            {Array.from({ length: i === 0 ? 3 : 1 }, (_, line) => (
              <div key={line} aria-hidden className="h-9 border-b border-enunas-gray-medium" />
            ))}
          </div>
        ))}
        <p className="m-0 text-[13px]">{MODEL_FORM.footnote}</p>
      </div>
    </main>
  )
}
