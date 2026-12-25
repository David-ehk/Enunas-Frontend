import { SERVICE_FACTS } from '@/app/constants'
import { LEGAL_LINKS, SELLER } from '@/lib/legal/seller'
import { paymentMethodsText } from '@/lib/paymentMethods'
import { WITHDRAWAL_CONSEQUENCES, WITHDRAWAL_RIGHT } from '@/lib/legal/withdrawalInstruction'
import LegalPage from '../components/LegalPage'
import type { LegalSection } from '../components/LegalPage'

const sections: LegalSection[] = [
  {
    id: 's1', num: '§ 1', label: 'Geltungsbereich', title: 'Geltungsbereich',
    paras: [
      'Diese Allgemeinen Geschäftsbedingungen gelten für alle Verträge zwischen David Emmanuel Hod Konan (Einzelunternehmen „Enunas"), Appenzellerstr. 113, 81475 München („Enunas") und Verbraucherinnen und Verbrauchern sowie Unternehmerinnen und Unternehmern („Kund:in"), die über den Online-Shop www.enunas.com abgeschlossen werden.',
      'Sie kaufen bei Enunas. Enunas verkauft Ihnen die Artikel im eigenen Namen. Die jeweilige Marke verschickt sie nur.',
      'Abweichende Bedingungen des Kunden werden nicht anerkannt, es sei denn, Enunas stimmt ihrer Geltung ausdrücklich schriftlich zu.',
    ],
  },
  {
    id: 's2', num: '§ 2', label: 'Vertragsschluss', title: 'Vertragsschluss',
    paras: [
      'Die Darstellung der Produkte im Online-Shop stellt kein rechtlich bindendes Angebot dar, sondern eine unverbindliche Aufforderung zur Bestellung.',
      'Mit dem Klick auf „Jetzt kaufen“ oder auf die Schaltfläche „Kaufen mit Apple Pay“ geben Sie ein verbindliches Angebot ab. Vorher können Sie alle Eingaben im Bestellvorgang prüfen und ändern.',
      'Wir nehmen Ihr Angebot an, indem wir Ihnen unmittelbar nach der Bestellung eine Auftragsbestätigung per E-Mail senden. Mit dem Zugang dieser E-Mail kommt der Kaufvertrag zustande. Das gilt für alle Zahlungsarten, auch für die Banküberweisung. Erhalten Sie innerhalb von 24 Stunden keine Auftragsbestätigung, sind Sie nicht mehr an Ihre Bestellung gebunden. Bereits geleistete Zahlungen erstatten wir dann unverzüglich.',
      'Vertragssprache ist Deutsch. Den Inhalt Ihrer Bestellung speichern wir. Sie finden ihn in der Auftragsbestätigung und in Ihrem Kundenkonto.',
    ],
  },
  {
    id: 's3', num: '§ 3', label: 'Preise & Zahlung', title: 'Preise und Zahlung',
    paras: [
      'Alle angegebenen Preise sind Endpreise in Euro und enthalten die gesetzliche Mehrwertsteuer. Versandkosten werden im Bestellprozess gesondert ausgewiesen.',
      ['Akzeptierte Zahlungsarten', `${paymentMethodsText()}. Apple Pay ist nur auf Geräten verfügbar, die es unterstützen.`],
      'Der Kaufpreis wird erst fällig, wenn der Kaufvertrag nach § 2 zustande gekommen ist.',
      ['Banküberweisung', `Bitte überweisen Sie den Betrag innerhalb von ${SERVICE_FACTS.transferDays} Tagen nach Zugang der Auftragsbestätigung. Bis dahin und bis zum Ende des Vertrags legen wir die Artikel für Sie zurück. Die Marke erhält Ihre Bestellung erst, wenn Ihre Zahlung eingegangen ist. Geht keine Zahlung ein, endet der Vertrag, sobald wir Ihnen die Stornierung per E-Mail mitteilen, frühestens ${SERVICE_FACTS.transferEndDays} Tage nach Zugang der Auftragsbestätigung. Ihnen entstehen keine Kosten. Eine spätere Zahlung erstatten wir vollständig.`],
      ['Andere Zahlungsarten', 'Kommt die Zahlung nicht zustande, weil Sie sie abbrechen oder der Zahlungsanbieter sie ablehnt, endet der Vertrag, ohne dass Ihnen Kosten entstehen.'],
    ],
  },
  {
    id: 's4', num: '§ 4', label: 'Lieferung & Versand', title: 'Lieferung und Versand',
    paras: [
      'Wir liefern derzeit nur innerhalb Deutschlands. Eine Expresslieferung bieten wir nicht an. Die Versandkosten berechnen wir pro Marke und weisen sie vor dem Absenden der Bestellung gesondert aus. Artikel verschiedener Marken kommen in getrennten Paketen.',
      `Die Lieferzeit nennen wir Ihnen beim Artikel und noch einmal vor dem Absenden der Bestellung. Ist dort nichts anderes angegeben, beträgt sie ${SERVICE_FACTS.deliveryDays} Werktage.`,
      'Bei Banküberweisung beginnt die Lieferzeit am Tag nach dem Eingang Ihrer Zahlung bei uns. Den Eingang bestätigen wir Ihnen per E-Mail. Bei allen anderen Zahlungsarten beginnt sie am Tag nach dem Zugang der Auftragsbestätigung.',
      'Können wir einen Artikel ohne unser Verschulden nicht liefern, weil uns die Marke trotz verbindlicher Zusage nicht beliefert, informieren wir Sie unverzüglich und können insoweit vom Vertrag zurücktreten. Bereits geleistete Zahlungen für diesen Artikel erstatten wir unverzüglich. Ihre gesetzlichen Rechte bleiben unberührt.',
    ],
  },
  {
    id: 's5', num: '§ 5', label: 'Eigentumsvorbehalt', title: 'Eigentumsvorbehalt',
    paras: [
      'Die Ware bleibt bis zur vollständigen Bezahlung des Kaufpreises Eigentum von David Emmanuel Hod Konan (Enunas).',
    ],
  },
  {
    id: 's6', num: '§ 6', label: 'Widerrufsrecht', title: 'Widerrufsrecht',
    paras: [
      'Verbraucherinnen und Verbraucher haben ein gesetzliches Widerrufsrecht. Es gilt die folgende Widerrufsbelehrung.',
      ['Widerrufsrecht', ...WITHDRAWAL_RIGHT],
      ['Folgen des Widerrufs', ...WITHDRAWAL_CONSEQUENCES],
      { href: LEGAL_LINKS.withdrawalInstruction, label: 'Widerrufsbelehrung mit Muster-Widerrufsformular' },
      { href: LEGAL_LINKS.withdraw, label: 'Vertrag online widerrufen' },
      ['Ergänzende Hinweise', 'Eine Retoure, die Sie im Kundenkonto anlegen, gilt als Widerruf für die gewählten Artikel. Wir müssen sie nicht genehmigen. Nach dem Widerruf nennen wir Ihnen die Rücksendeadresse der jeweiligen Marke und eine Retourennummer. Ein vorfrankiertes Retourenlabel stellen wir nicht bereit. Für mangelhafte Ware gilt § 7.'],
    ],
  },
  {
    id: 's7', num: '§ 7', label: 'Mängelansprüche', title: 'Mängelansprüche und Garantie',
    paras: [
      `Ist ein Artikel mangelhaft, ist Enunas Ihr Ansprechpartner. Schreiben Sie uns an ${SELLER.email}. An die Marke müssen Sie sich nicht wenden.`,
      'Es gelten die gesetzlichen Mängelhaftungsrechte. Die Verjährungsfrist für Mängelansprüche beträgt zwei Jahre ab Lieferung der Ware. Reparieren wir die Ware wegen eines Mangels, verlängert sich diese Frist einmalig um zwölf Monate, wenn Sie als Verbraucherin oder Verbraucher gekauft haben.',
      'Ist die Ware mangelhaft, tragen wir die Kosten der Rücksendung. Bitte geben Sie diese Kosten zusammen mit der Sendungsnummer im Kundenkonto an oder schreiben Sie uns.',
      'Gewähren Hersteller eine Herstellergarantie, gelten deren Bedingungen zusätzlich zu den gesetzlichen Mängelansprüchen und schränken diese nicht ein.',
    ],
  },
  {
    id: 's8', num: '§ 8', label: 'Haftung', title: 'Haftung',
    paras: [
      'Enunas haftet unbeschränkt für Schäden aus der Verletzung von Leben, Körper oder Gesundheit, bei Vorsatz oder grober Fahrlässigkeit sowie nach dem Produkthaftungsgesetz.',
      'Bei leicht fahrlässiger Verletzung wesentlicher Vertragspflichten ist die Haftung auf den vertragstypisch vorhersehbaren Schaden begrenzt. Eine weitergehende Haftung für leichte Fahrlässigkeit ist ausgeschlossen.',
    ],
  },
  {
    id: 's9', num: '§ 9', label: 'Streitschlichtung', title: 'Streitschlichtung',
    paras: [
      'Enunas ist weder bereit noch verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.',
    ],
  },
  {
    id: 's10', num: '§ 10', label: 'Anwendbares Recht', title: 'Anwendbares Recht & Gerichtsstand',
    paras: [
      'Es gilt das Recht der Bundesrepublik Deutschland unter Ausschluss des UN-Kaufrechts.',
      'Gerichtsstand für alle Streitigkeiten mit Kaufleuten und juristischen Personen des öffentlichen Rechts ist München.',
      'Sollten einzelne Bestimmungen unwirksam sein, bleibt die Wirksamkeit der übrigen Bestimmungen unberührt.',
    ],
  },
]

export default function AgbsPage() {
  return (
    <LegalPage
      kicker="Rechtliches — AGB"
      title={<>Allgemeine<br />Geschäfts&shy;bedingungen</>}
      lede="Diese Regeln gelten, wenn Sie bei Enunas einkaufen."
      meta={['Fassung 3.0', 'Gültig ab 24. Dezember 2026']}
      sections={sections}
      contact={{
        aside: 'Etwas unklar? Wir erklären jeden Paragrafen gern in einfachen Worten.',
        eyebrow: 'Kontakt',
        heading: <>Noch Fragen?</>,
        email: 'info@enunas.com',
        hours: `${SERVICE_FACTS.supportDays} · ${SERVICE_FACTS.supportHours}`,
      }}
    />
  )
}
