import Image from 'next/image'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'

export default function WarrantyNotice() {
  return (
    <Sheet>
      <SheetTrigger
        className="font-league-spartan tracking-[0.04em] text-[11px] text-enunas-purple underline underline-offset-4 cursor-pointer transition-opacity duration-300 ease-out-expo hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-enunas-purple"
      >
        Gesetzliche Gewährleistung: mindestens 2 Jahre
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetTitle className="sr-only">Gesetzliche Gewährleistung</SheetTitle>
        <Image
          src="/assets/legal/gesetzliche-gewaehrleistung.jpg"
          alt="Gesetzliche Gewährleistung – harmonisierte Mitteilung der EU"
          width={1219}
          height={1668}
          className="w-full h-auto"
          sizes="(max-width: 640px) 100vw, 448px"
        />
      </SheetContent>
    </Sheet>
  )
}
