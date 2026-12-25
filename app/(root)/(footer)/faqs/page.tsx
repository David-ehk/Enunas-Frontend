'use client'

import { SERVICE_FACTS } from '@/app/constants'
import { paymentMethodsText } from '@/lib/paymentMethods'
import { FAULTY_GOODS, REFUND_TIME, RETURN_CONDITION, RETURN_POSTAGE } from '@/lib/legal/returnTexts'

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import Link from 'next/link'

const faqs = [
  {
    id: 'einkaufen',
    category: 'Einkaufen',
    items: [
      {
        q: 'Bei wem kaufe ich?',
        a: 'Du kaufst bei Enunas. Die Marke verschickt nur die Ware. Bei allen Fragen zu deiner Bestellung sind wir für dich da.',
      },
      {
        q: 'Wie gebe ich eine Bestellung auf?',
        a: 'Wählen Sie Ihre gewünschten Artikel aus, fügen Sie diese dem Warenkorb hinzu und folgen Sie dem Checkout-Prozess. Sie können mit einem Konto bestellen.',
      },
      {
        q: 'Kann ich meine Bestellung nach der Aufgabe ändern?',
        a: 'Schreib uns bitte so schnell wie möglich. Sobald deine Bestellung versendet wurde, können wir sie nicht mehr ändern oder stornieren. Dein Widerrufsrecht bleibt bestehen.',
      },
      {
        q: 'Welche Größen sind verfügbar?',
        a: 'Das Größenangebot variiert je nach Marke und Produkt. Die verfügbaren Größen werden auf der jeweiligen Produktseite angezeigt.',
      },
    ],
  },
  {
    id: 'zahlung',
    category: 'Zahlung',
    items: [
      {
        q: 'Welche Zahlungsmethoden akzeptieren Sie?',
        a: `Du kannst mit diesen Zahlungsarten bezahlen: ${paymentMethodsText()}. Apple Pay siehst du nur auf Geräten, die es unterstützen.`,
      },
      {
        q: 'Wann wird meine Zahlung abgebucht?',
        a: `Direkt nach deiner Bestellung bestätigen wir sie per E-Mail. Damit kommt der Kaufvertrag zustande und der Betrag wird fällig. Mit Karte, PayPal oder Apple Pay bezahlst du sofort. Bei Banküberweisung überweist du bitte innerhalb von ${SERVICE_FACTS.transferDays} Tagen nach Erhalt der Auftragsbestätigung. Fehlt das Geld nach etwa ${SERVICE_FACTS.transferReminderDays} Tagen noch, erinnern wir dich per E-Mail. Bis dein Geld da ist, legen wir die Artikel für dich zurück. Danach bekommt die Marke deine Bestellung, und deine Lieferzeit beginnt am Tag nach dem Geldeingang. Kommt kein Geld an, stornieren wir die Bestellung frühestens nach ${SERVICE_FACTS.transferEndDays} Tagen und schreiben dir eine E-Mail.`,
      },
      {
        q: 'Ist meine Zahlung sicher?',
        a: 'Deine Sicherheit hat für uns oberste Priorität. Deine Zahlung wird über den europäischen Zahlungsdienstleister Mollie verarbeitet, der nach dem strengen PCI DSS Level 1 zertifiziert ist. Alle Daten werden dabei durch eine SSL-Verschlüsselung geschützt. Deine sensiblen Kartendaten landen bei uns nicht auf dem Server – sie werden direkt und sicher von Mollie verarbeitet. So bleibst du bei jedem Einkauf auf der sicheren Seite.',
      },
    ],
  },
  {
    id: 'versand',
    category: 'Versand',
    items: [
       {
        q: 'Wohin liefern wir?',
        a: 'Aktuell liefern wir innerhalb Deutschlands. Die EU folgt in Kürze – bleib dran!',
      },
      {
        q: 'Wie lange dauert die Lieferung?',
        a: `Die Lieferzeit hängt von der Marke ab. Sie steht beim Artikel und vor dem Absenden der Bestellung. Steht dort nichts anderes, dauert es ${SERVICE_FACTS.deliveryDays} Werktage innerhalb Deutschlands. Eine Expresslieferung bieten wir nicht an.`,
      },
      {
        q: 'Wie viel kostet der Versand?',
        a: 'Die Versandkosten werden pro Marke berechnet und dir vor dem Bezahlen in der Bestellübersicht einzeln ausgewiesen. Einige Marken versenden kostenfrei.',
      },
      {
        q: 'Kann ich meine Bestellung verfolgen?',
        a: 'Nach dem Versand erhalten Sie eine E-Mail mit Ihrer Tracking-Nummer. Den Status Ihrer Sendung können Sie jederzeit unter Sendungsverfolgung einsehen.',
      },
    ],
  },
  {
    id: 'konto',
    category: 'Mein Konto',
    items: [
      {
        q: 'Wie erstelle ich ein Konto?',
        a: 'Klicken Sie auf das Konto-Symbol oben rechts und wählen Sie „Registrieren". Die Anmeldung dauert nur wenige Minuten.',
      },
      {
        q: 'Ich habe mein Passwort vergessen. Was tun?',
        a: 'Klicken Sie auf „Passwort vergessen?" auf der Anmeldeseite. Wir senden Ihnen einen 6-stelligen Code an Ihre hinterlegte E-Mail-Adresse, mit dem Sie ein neues Passwort festlegen können.',
      },
      {
        q: 'Wie kann ich meine persönlichen Daten ändern?',
        a: 'In deinem Konto unter „Einstellungen“ kannst du deine persönlichen Daten ändern. Die Lieferadresse wählst du bei jeder Bestellung in der Kasse. Zahlungsdaten speichern wir nicht.',
      },
    ],
  },
  {
    id: 'ruecksendung',
    category: 'Rücksendung & Umtausch',
    items: [
      {
        q: 'Wie initiiere ich eine Rücksendung?',
        a: 'Melde dich in deinem Konto an, wähle die Bestellung und klicke auf „Retoure einleiten“. Das gilt als Widerruf, wir müssen ihn nicht genehmigen. Ohne Anmeldung geht es über „Vertrag widerrufen“ am Ende jeder Seite. Danach nennen wir dir die Rücksendeadresse der Marke und eine Retourennummer.',
      },
      {
        q: 'Wie lange habe ich Zeit für eine Rücksendung?',
        a: `Du kannst deine Bestellung innerhalb von 14 Tagen nach Erhalt der letzten Ware widerrufen. Danach hast du 14 Tage Zeit, die Ware zurückzusenden. ${RETURN_CONDITION}`,
      },
      {
        q: 'Wer bezahlt die Rücksendung?',
        a: RETURN_POSTAGE,
      },
      {
        q: 'Was mache ich, wenn ein Artikel fehlerhaft ist?',
        a: FAULTY_GOODS,
      },
      {
        q: 'Wann erhalte ich meine Rückerstattung?',
        a: `${REFUND_TIME} Gibst du Artikel zurück und fällt der Bestellwert einer Marke dadurch unter ihre Grenze für kostenlosen Versand, berechnen wir den Versand nicht nachträglich.`,
      },
    ],
  },
  {
    id: 'marken',
    category: 'Marken & Produkte',
    items: [
      {
        q: 'Wie werden Marken auf Enunas ausgewählt?',
        a: 'Jede Marke auf Enunas wird sorgfältig geprüft und kuratiert. Wir arbeiten ausschließlich mit authentischen, qualitätsbewussten Labels zusammen.',
      },
      {
        q: 'Sind alle Produkte auf Enunas original?',
        a: 'Ja. Wir garantieren die Authentizität aller Produkte auf unserer Plattform — jede Marke ist ein direkter Partner von Enunas.',
      },
      {
        q: 'Kann ich als Marke auf Enunas verkaufen?',
        a: 'Wir freuen uns über Bewerbungen. Besuchen Sie unsere Markenpartner-Seite und füllen Sie das Bewerbungsformular aus — wir melden uns zeitnah.',
      },
    ],
  },
]

export default function FaqsPage() {
  return (
    <div className="bg-white min-h-screen">

      {/* Hero */}
      <section className="px-6 pt-24 pb-20 text-center border-b border-[#E8E8E8]">
        <p
          className="text-[10px] uppercase tracking-[0.25em] text-[#6B6B6B] mb-6"
          style={{ fontFamily: 'var(--font-league-spartan)' }}
        >
          Kundenservice
        </p>
        <h1
          className="text-4xl lg:text-[52px] font-light text-[#0A0A0A] mb-10 leading-[1.15]"
          style={{ fontFamily: 'var(--font-Cormorant-Garamond)' }}
        >
          Willkommen.<br />
          Wie können wir dir heute helfen?
        </h1>
        <div className="inline-flex">
          <Link
            href="/kundenservice"
            className="px-10 py-3 border border-[#E8E8E8] text-[10px] tracking-[0.2em] uppercase text-[#6B6B6B] hover:border-[#370E4D] hover:text-[#370E4D] transition-colors duration-300"
            style={{ fontFamily: 'var(--font-league-spartan)' }}
          >
            Kontakt
          </Link>
          <span
            className="px-10 py-3 border border-[#370E4D] bg-[#370E4D] text-[10px] tracking-[0.2em] uppercase text-white"
            style={{ fontFamily: 'var(--font-league-spartan)' }}
          >
            FAQs
          </span>
        </div>
      </section>

      {/* Accordion */}
      <section className="max-w-2xl mx-auto px-6 py-20 lg:py-28">
        <Accordion type="single" collapsible className="w-full">
          {faqs.map((group) => (
            <AccordionItem
              key={group.id}
              value={group.id}
              className="border-b border-[#E8E8E8] last:border-b-0"
            >
              <AccordionTrigger className="py-7 hover:no-underline group/trigger [&>svg]:hidden">
                <div className="flex w-full items-center justify-between">
                  <span
                    className="text-[22px] font-light text-[#0A0A0A] group-hover/trigger:text-[#370E4D] transition-colors duration-300 tracking-wide"
                    style={{ fontFamily: 'var(--font-Cormorant-Garamond)' }}
                  >
                    {group.category}
                  </span>
                  <span
                    className="text-[#6B6B6B] group-data-[state=open]/trigger:rotate-45 transition-transform duration-300 text-lg leading-none"
                    style={{ fontFamily: 'var(--font-league-spartan)' }}
                  >
                    +
                  </span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="overflow-hidden">
                <div className="pb-4">
                  {group.items.map((item, i) => (
                    <div key={i} className="border-t border-[#E8E8E8] py-6">
                      <p
                        className="text-[11px] uppercase tracking-[0.15em] text-[#0A0A0A] mb-3"
                        style={{ fontFamily: 'var(--font-league-spartan)' }}
                      >
                        {item.q}
                      </p>
                      <p
                        className="text-[13px] leading-[1.7] text-[#6B6B6B]"
                        style={{ fontFamily: 'var(--font-league-spartan)' }}
                      >
                        {item.a}
                      </p>
                    </div>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

    </div>
  )
}
