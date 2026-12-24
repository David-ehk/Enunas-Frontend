import type { Metadata } from 'next'
import { SERVICE_FACTS } from '@/app/constants'
import { LEGAL_LINKS, SELLER } from '@/lib/legal/seller'
import { MODEL_FORM, WITHDRAWAL_CONSEQUENCES, WITHDRAWAL_RIGHT } from '@/lib/legal/withdrawalInstruction'
import LegalPage from '../components/LegalPage'
import type { LegalSection } from '../components/LegalPage'

export const metadata: Metadata = {
  title: 'Widerrufsbelehrung | Enunas',
  description: 'Widerrufsbelehrung und Muster-Widerrufsformular für Bestellungen bei Enunas.',
}

const sections: LegalSection[] = [
  {
    id: 'recht', num: '01', label: 'Widerrufsrecht', title: 'Widerrufsrecht',
    paras: [...WITHDRAWAL_RIGHT, { href: LEGAL_LINKS.withdraw, label: 'Vertrag online widerrufen' }],
  },
  {
    id: 'folgen', num: '02', label: 'Folgen des Widerrufs', title: 'Folgen des Widerrufs',
    paras: [...WITHDRAWAL_CONSEQUENCES],
  },
  {
    id: 'formular', num: '03', label: 'Muster-Widerrufsformular', title: MODEL_FORM.title,
    paras: [
      MODEL_FORM.intro,
      `– ${MODEL_FORM.to}`,
      ...MODEL_FORM.fields.map(field => `– ${field}`),
      MODEL_FORM.footnote,
      { href: LEGAL_LINKS.withdrawalForm, label: 'Formular zum Ausdrucken öffnen' },
    ],
  },
]

export default function WiderrufsbelehrungPage() {
  return (
    <LegalPage
      kicker="Rechtliches — Widerruf"
      title={<>Widerrufs&shy;belehrung</>}
      lede="So können Sie Ihre Bestellung widerrufen, und das passiert danach."
      meta={['Stand 24. Dezember 2026']}
      sections={sections}
      contact={{
        aside: 'Am schnellsten geht es online über „Vertrag widerrufen“ am Ende jeder Seite.',
        eyebrow: 'Kontakt',
        heading: <>Noch Fragen?</>,
        email: SELLER.email,
        hours: `${SERVICE_FACTS.supportDays} · ${SERVICE_FACTS.supportHours}`,
      }}
    />
  )
}
