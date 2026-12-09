import { SERVICE_FACTS } from '@/app/constants'
import LegalPage from '../components/LegalPage'
import type { LegalSection } from '../components/LegalPage'

const sections: LegalSection[] = [
  {
    id: 's1', num: '§ 1', label: 'Geltungsbereich', title: 'Geltungsbereich',
    paras: [
      'Diese Allgemeinen Geschäftsbedingungen gelten für alle Verträge zwischen David Emmanuel Hod Konan (Einzelunternehmen „Enunas"), Appenzellerstr. 113, 81475 München („Enunas") und Verbraucherinnen und Verbrauchern sowie Unternehmerinnen und Unternehmern („Kund:in"), die über den Online-Shop www.enunas.com abgeschlossen werden.',
      'Abweichende Bedingungen des Kunden werden nicht anerkannt, es sei denn, Enunas stimmt ihrer Geltung ausdrücklich schriftlich zu.',
    ],
  },
  {
    id: 's2', num: '§ 2', label: 'Vertragsschluss', title: 'Vertragsschluss',
    paras: [
      'Die Darstellung der Produkte im Online-Shop stellt kein rechtlich bindendes Angebot dar, sondern eine unverbindliche Aufforderung zur Bestellung.',
      'Durch Anklicken des Buttons „Jetzt kaufen" gibt der Kunde ein verbindliches Angebot ab. Der Kaufvertrag kommt erst mit Versand der Auftragsbestätigung per E-Mail zustande.',
      'Enunas kann Bestellungen ohne Angabe von Gründen ablehnen.',
    ],
  },
  {
    id: 's3', num: '§ 3', label: 'Preise & Zahlung', title: 'Preise und Zahlung',
    paras: [
      'Alle angegebenen Preise sind Endpreise in Euro und enthalten die gesetzliche Mehrwertsteuer. Versandkosten werden im Bestellprozess gesondert ausgewiesen.',
      ['Akzeptierte Zahlungsarten', 'Visa, Mastercard, American Express, PayPal, Klarna (Sofortüberweisung, Rechnung, Ratenkauf), Apple Pay und Google Pay.'],
      'Der Rechnungsbetrag ist mit Bestellabschluss fällig. Bei Zahlung auf Rechnung gilt das jeweilige Zahlungsziel gemäß Klarna-Bedingungen.',
    ],
  },
  {
    id: 's4', num: '§ 4', label: 'Lieferung & Versand', title: 'Lieferung und Versand',
    paras: [
      `Lieferungen erfolgen derzeit ausschließlich innerhalb Deutschlands. Eine Lieferung in weitere Länder ist künftig möglich. Die Lieferzeit hängt von der jeweiligen Marke ab und beträgt in der Regel ${SERVICE_FACTS.deliveryDays} Werktage; bei Artikeln, die auf Bestellung angefertigt werden, kann sie länger dauern. Eine Expresslieferung wird nicht angeboten. Die Versandkosten werden pro Marke berechnet und dir vor Abschluss der Bestellung gesondert ausgewiesen.`,
      'Die Lieferfrist beginnt am Tag nach Vertragsschluss. Ist ein Artikel nicht vorrätig, wird der Kunde umgehend informiert und kann die Bestellung kostenfrei stornieren.',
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
      'Verbrauchern steht ein gesetzliches Widerrufsrecht zu. Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag, an dem der Kunde oder ein benannter Dritter die Waren in Besitz genommen hat.',
      'Zur Ausübung genügt eine eindeutige Erklärung — etwa per E-Mail an info@enunas.com oder über das Online-Rückgabeformular. Zur Fristwahrung reicht die rechtzeitige Absendung der Mitteilung.',
      'Die Kunden haben die Waren unverzüglich und in jedem Fall spätestens binnen vierzehn Tagen ab dem Tag, an dem sie Enunas über den Widerruf unterrichten, zurückzusenden. Nach dem Antrag werden die Rücksendeadresse der jeweiligen Marke sowie eine Retourennummer im Kundenkonto angezeigt; die Rücksendung erfolgt an diese Adresse.',
      'Die Kunden tragen die unmittelbaren Kosten der Rücksendung der Waren. Ein vorfrankiertes Retourenlabel wird nicht bereitgestellt. Ist die Ware mangelhaft (beschädigt, defekt oder nicht wie beschrieben), erstattet Enunas die nachgewiesenen Rücksendekosten; die Kunden geben diese zusammen mit der Sendungsnummer im Kundenkonto an.',
      'Im Falle eines wirksamen Widerrufs erstattet Enunas alle Zahlungen innerhalb von vierzehn Tagen zurück, sofern die Ware eingegangen ist oder deren Rücksendung nachgewiesen wurde.',
    ],
  },
  {
    id: 's7', num: '§ 7', label: 'Mängelansprüche', title: 'Mängelansprüche und Garantie',
    paras: [
      'Es gelten die gesetzlichen Mängelhaftungsrechte. Die Verjährungsfrist für Mängelansprüche beträgt zwei Jahre ab Lieferung der Ware.',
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
      lede="Klare Spielregeln schaffen Vertrauen — für Sie als Kund:in und für uns als Plattform."
      meta={['Fassung 2.0', 'Gültig ab Juni 2026']}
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
