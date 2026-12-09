import Link from 'next/link'

export default function ForgotPasswordLink() {
  return (
    <Link
      href="/passwort-vergessen"
      className="block font-league-spartan text-[11px] uppercase tracking-[0.12em] text-enunas-gray-medium hover:text-enunas-purple transition-colors duration-200"
    >
      Passwort vergessen?
    </Link>
  )
}
