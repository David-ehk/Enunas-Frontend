import Link from 'next/link'
import { LEGAL_LINKS } from '@/lib/legal/seller'

// Stands wherever an account can be created. Opens a new tab, so a filled form is not lost.
export default function PrivacyNote() {
  return (
    <p className="font-league-spartan text-xs text-enunas-gray-medium">
      Hinweise zum Datenschutz:{' '}
      <Link href={LEGAL_LINKS.privacy} target="_blank" className="underline underline-offset-4 transition-opacity duration-300 ease-out-expo hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-enunas-purple">
        Datenschutzerklärung
      </Link>
    </p>
  )
}
