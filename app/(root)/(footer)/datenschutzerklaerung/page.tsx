import { SELLER, SELLER_ADDRESS } from '@/lib/legal/seller'
import LegalPage from '../components/LegalPage'
import type { LegalSection } from '../components/LegalPage'

const sections: LegalSection[] = [
  {
    id: 'v', num: '01', label: 'Verantwortlicher', title: 'Verantwortlicher',
    paras: [
      `Verantwortlich für die Verarbeitung personenbezogener Daten auf dieser Website ist ${SELLER_ADDRESS}.`,
      ['Datenschutz-Kontakt', SELLER.email, SELLER.phone],
    ],
  },
  {
    id: 'e', num: '02', label: 'Besuch der Website', title: 'Besuch der Website',
    paras: [
      'Beim Aufruf unserer Website übermittelt Ihr Browser technisch notwendige Daten: IP-Adresse, Datum und Uhrzeit, aufgerufene Adresse, zuvor besuchte Seite, Browsertyp und Betriebssystem. Wir und unsere Hosting-Dienstleister verarbeiten sie, um die Seiten auszuliefern, Fehler zu finden und Angriffe abzuwehren, etwa durch eine Begrenzung der Anfragen je IP-Adresse. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO. Unser berechtigtes Interesse ist der sichere Betrieb des Shops. Die Daten werden gelöscht, sobald sie dafür nicht mehr nötig sind.',
      'Einige Videos und Bilder lädt Ihr Browser direkt vom Speicherdienst UploadThing oder von Amazon Web Services. Dabei erhält der jeweilige Dienst Ihre IP-Adresse (Art. 6 Abs. 1 lit. f DSGVO, Interesse an einer schnellen Auslieferung).',
    ],
  },
  {
    id: 'k', num: '03', label: 'Kundenkonto', title: 'Kundenkonto',
    paras: [
      'Für ein Kundenkonto verarbeiten wir Name, E-Mail-Adresse, Passwort (nur als Hashwert) sowie die Angaben, die Sie selbst ergänzen, zum Beispiel Lieferadressen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO. Für eine Bestellung ist ein Konto nötig.',
      ['Anmeldung mit Google', 'Sie können sich auch mit Ihrem Google-Konto anmelden. Mit dem Anmeldeformular lädt Ihr Browser dafür ein Skript von Google. Google erhält dabei Ihre IP-Adresse und kann eigene Cookies setzen oder lesen. Wenn Sie die Anmeldung nutzen, erhalten wir von Google Ihre E-Mail-Adresse, Ihren Namen, gegebenenfalls Ihr Profilbild und eine Kennung Ihres Google-Kontos (Art. 6 Abs. 1 lit. b und f DSGVO). Sie können sich stattdessen mit E-Mail und Passwort registrieren.'],
      'Sie können Ihr Konto in den Einstellungen selbst löschen, sobald keine Bestellung mehr offen ist und die letzte Lieferung mindestens 14 Tage zurückliegt. Profil, gespeicherte Adressen und die Verknüpfung mit Google werden dann sofort entfernt. Bestelldaten bewahren wir auf, soweit das Gesetz es verlangt.',
    ],
  },
  {
    id: 'b', num: '04', label: 'Bestellung & Lieferung', title: 'Bestellung und Lieferung',
    paras: [
      'Für Ihre Bestellung verarbeiten wir Name, E-Mail-Adresse, Lieferadresse, eine freiwillig angegebene Telefonnummer, die bestellten Artikel, Beträge, Zahlungsstatus und Sendungsdaten. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO. Ohne diese Daten können wir den Vertrag nicht schließen und nicht liefern. Nur die Telefonnummer ist freiwillig.',
      ['Weitergabe an die Marken', 'Ihre Artikel verschickt die jeweilige Marke. Deshalb stellen wir jeder Marke, von der Sie etwas bestellen, die Daten bereit, die sie für Versand und Rücksendung braucht: Name, Lieferadresse, gegebenenfalls Telefonnummer und die bestellten Artikel dieser Marke. Die Marke gibt Name und Adresse an ihren Versanddienstleister weiter (Art. 6 Abs. 1 lit. b DSGVO).'],
      ['Adressvorschläge von Google', 'Wenn Sie im Bestellvorgang eine Adresse eintippen, schlagen wir passende Adressen vor. Dafür nutzen wir Google Maps Platform. Erst mit Ihrer Eingabe lädt Ihr Browser ein Skript von Google und übermittelt die eingegebenen Zeichen und Ihre IP-Adresse (Art. 6 Abs. 1 lit. f DSGVO, Interesse an richtigen Lieferadressen).'],
    ],
  },
  {
    id: 'z', num: '05', label: 'Zahlung', title: 'Zahlung',
    paras: [
      'Zahlungen wickelt Mollie B.V., Keizersgracht 126, 1015 CW Amsterdam, Niederlande, für uns ab. Wir übermitteln Mollie den Betrag und die Bestellnummer. Ihre Zahlungsdaten geben Sie direkt bei Mollie oder beim Anbieter der gewählten Zahlungsart ein. Bei Apple Pay leiten wir ein verschlüsseltes Zahlungstoken an Mollie weiter. Vollständige Karten- oder Kontodaten speichern wir nicht. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.',
      'Mollie und der Anbieter der gewählten Zahlungsart, zum Beispiel PayPal, verarbeiten Daten auch in eigener Verantwortung, etwa zur Betrugsprävention.',
      ['Datenschutzinformationen Mollie', 'https://www.mollie.com/de/privacy'],
    ],
  },
  {
    id: 'w', num: '06', label: 'Widerruf & Rückgabe', title: 'Widerruf und Rückgabe',
    paras: [
      'Wenn Sie einen Vertrag online widerrufen, speichern wir Bestellnummer, E-Mail-Adresse, betroffene Artikel, Ihre Anmerkung, den Zeitpunkt und einen Hashwert Ihrer IP-Adresse. So können wir den Widerruf bearbeiten, nachweisen und Missbrauch erkennen (Art. 6 Abs. 1 lit. b, c und f DSGVO). Die betroffene Marke erfährt, welche Artikel Sie widerrufen haben. Für eine Rücksendung verarbeiten wir außerdem Sendungsnummer und Versanddienst, bei mangelhafter Ware auch Ihre Angaben zu den Rücksendekosten.',
    ],
  },
  {
    id: 'm', num: '07', label: 'E-Mail & Kontakt', title: 'E-Mail und Kontakt',
    paras: [
      'Wir senden Ihnen E-Mails zu Konto, Bestellung, Versand und Rückgabe (Art. 6 Abs. 1 lit. b DSGVO). Den Versand übernimmt der Dienstleister Resend. Er erhält dafür Ihre E-Mail-Adresse und den Inhalt der Nachricht.',
      'Nach Ihrer ersten bezahlten Bestellung senden wir Ihnen einmal eine persönliche Dankes-E-Mail (Art. 6 Abs. 1 lit. f DSGVO, Interesse am persönlichen Kontakt mit unseren Kunden).',
      'Wenn Sie uns schreiben oder anrufen, verarbeiten wir Ihre Angaben, um die Anfrage zu beantworten (Art. 6 Abs. 1 lit. b oder f DSGVO).',
      'Derzeit versenden wir keinen Newsletter. Bevor wir einen anbieten, ergänzen wir diese Erklärung.',
    ],
  },
  {
    id: 'c', num: '08', label: 'Speicher im Browser & Messung', title: 'Speicher im Browser und Reichweitenmessung',
    paras: [
      'Wir speichern lokal in Ihrem Browser, was der Shop zum Funktionieren braucht: Warenkorb, Merkliste, Anmeldung, letzte Suchbegriffe, ein angenommenes Angebot und die Nummer einer laufenden Bestellung. Diese Angaben bleiben, bis Sie sie im Browser löschen oder der Shop sie entfernt. Rechtsgrundlage ist § 25 Abs. 2 Nr. 2 TDDDG. Werbe-Cookies setzen wir nicht.',
      'Zur Reichweitenmessung können wir PostHog einsetzen. Auf Ihrem Gerät bleibt dafür nichts gespeichert, und wir zeichnen keine Sitzungen auf. Nur beim Start prüft PostHog, ob der Speicher Ihres Browsers verfügbar ist. Dazu wird ein Testwert ohne Bezug zu Ihnen geschrieben und sofort wieder gelöscht. PostHog vergibt je Seitenaufruf eine zufällige Kennung, die nur im Arbeitsspeicher der geöffneten Seite liegt, und erhält technisch bedingt Ihre IP-Adresse, Browser und Bildschirmgröße (Art. 6 Abs. 1 lit. f DSGVO, Interesse an der Verbesserung des Shops).',
      ['Diese Ereignisse messen wir', 'Aufgerufene und verlassene Seiten (Adresse ohne Suchparameter und ohne Bestellnummer); „search“ (Suchbegriff in Kleinbuchstaben, höchstens 100 Zeichen, und Anzahl der Treffer); „add_to_cart“ (Produkt-ID, Marken-Kürzel, Preis und Größe); „product_view“ (Produkt-ID, Marken-Kürzel und Preis); „begin_checkout“ und „purchase“ (Betrag und Anzahl der Artikel, ohne Bestellnummer). Wir verknüpfen sie nicht mit Ihrem Kundenkonto.'],
    ],
  },
  {
    id: 'p', num: '09', label: 'Markenpartner', title: 'Bewerbung und Konto von Marken',
    paras: [
      'Wenn Sie sich als Marke bewerben, verarbeiten wir Ihre Angaben zu Person, Unternehmen, Kontakt, Steuern und Auszahlung (Art. 6 Abs. 1 lit. b und c DSGVO). Eine Umsatzsteuer-Identifikationsnummer können wir beim Bundeszentralamt für Steuern prüfen. Nutzen Sie im Markenportal die KI-Hilfe für Produkttexte oder Größentabellen, übermitteln wir die dafür nötigen Produktangaben und Bilder an OpenAI. Daten von Kundinnen und Kunden gehören nicht dazu.',
    ],
  },
  {
    id: 'd', num: '10', label: 'Empfänger', title: 'Empfänger und Dienstleister',
    paras: [
      'Neben den Marken und deren Versanddienstleistern erhalten diese Dienstleister Daten, soweit ihre Aufgabe es erfordert:',
      ['Betrieb', 'Vercel (Hosting der Website)', 'Amazon Web Services (Server und Bildspeicher)', 'Neon (Datenbank)', 'UploadThing (Videos und Bilder)'],
      ['Funktionen', 'Resend (E-Mail-Versand)', 'Mollie (Zahlung)', 'Google (Anmeldung mit Google, Adressvorschläge)', 'PostHog (Reichweitenmessung, soweit eingesetzt)', 'OpenAI (KI-Hilfe im Markenportal)'],
      'Darüber hinaus geben wir Daten nur weiter, wenn ein Gesetz uns dazu verpflichtet, wenn es zur Durchsetzung von Ansprüchen nötig ist oder wenn Sie eingewilligt haben. Zu Werbezwecken geben wir keine Daten weiter.',
    ],
  },
  {
    id: 't', num: '11', label: 'Übermittlung in Drittländer', title: 'Übermittlung in Drittländer',
    paras: [
      'Einige dieser Dienstleister oder ihre Mutterunternehmen haben ihren Sitz in den USA. Daten können deshalb auch dort verarbeitet werden. Für Unternehmen, die nach dem EU-US Data Privacy Framework zertifiziert sind, gilt der Angemessenheitsbeschluss der EU-Kommission vom 10. Juli 2023 (Art. 45 DSGVO). In den übrigen Fällen ist eine Übermittlung nur mit geeigneten Garantien zulässig, insbesondere mit den Standardvertragsklauseln der EU-Kommission (Art. 46 DSGVO). Welche Grundlage für einen bestimmten Dienstleister gilt und eine Kopie der Garantien erfahren Sie auf Anfrage unter info@enunas.com.',
    ],
  },
  {
    id: 'l', num: '12', label: 'Speicherdauer', title: 'Speicherdauer',
    paras: [
      'Wir speichern Daten nur so lange, wie der jeweilige Zweck es erfordert. Buchungsbelege wie Rechnungen bewahren wir acht Jahre auf, Handels- und Geschäftsbriefe sechs Jahre, Bücher und Aufzeichnungen zehn Jahre (§ 147 AO, § 257 HGB). Die Frist beginnt mit dem Ende des Kalenderjahres, in dem die Unterlage entstanden ist. Daten zu einem Widerruf speichern wir zusammen mit der Bestellung. Kontodaten speichern wir, bis Sie das Konto löschen.',
    ],
  },
  {
    id: 'r', num: '13', label: 'Ihre Rechte', title: 'Ihre Rechte nach DSGVO',
    paras: [
      'Sie haben das Recht auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18) und Datenübertragbarkeit (Art. 20 DSGVO). Eine Einwilligung können Sie jederzeit mit Wirkung für die Zukunft widerrufen. Schreiben Sie dafür an info@enunas.com.',
      'Eine automatisierte Entscheidung im Einzelfall nach Art. 22 DSGVO findet bei uns nicht statt.',
      ['Beschwerderecht', 'Sie können sich bei einer Datenschutzaufsichtsbehörde beschweren. Für uns zuständig ist das Bayerische Landesamt für Datenschutzaufsicht (BayLDA), Promenade 18, 91522 Ansbach.'],
    ],
  },
  {
    id: 'o', num: '14', label: 'Widerspruchsrecht', title: 'Ihr Widerspruchsrecht',
    paras: [
      ['Widerspruch nach Art. 21 DSGVO', 'Soweit wir Daten auf Grundlage eines berechtigten Interesses verarbeiten (Art. 6 Abs. 1 lit. f DSGVO), können Sie aus Gründen, die sich aus Ihrer besonderen Situation ergeben, jederzeit widersprechen. Wir verarbeiten die Daten dann nicht mehr, es sei denn, wir haben zwingende schutzwürdige Gründe oder brauchen sie für Rechtsansprüche. Der Verarbeitung für Direktwerbung können Sie jederzeit ohne Begründung widersprechen. Eine E-Mail an info@enunas.com genügt.'],
    ],
  },
  {
    id: 's', num: '15', label: 'Sicherheit & Änderungen', title: 'Sicherheit und Änderungen',
    paras: [
      'Die Verbindung zu unserer Website ist mit TLS verschlüsselt. Wir passen diese Erklärung an, wenn sich unsere Verarbeitung oder die Rechtslage ändert. Es gilt die Fassung, die Sie hier abrufen.',
    ],
  },
]

export default function DatenschutzerklaerungPage() {
  return (
    <LegalPage
      kicker="Rechtliches — Datenschutz"
      title={<>Datenschutz&shy;erklärung</>}
      lede="Ihre Daten gehören Ihnen. Wir erklären offen, welche wir erheben, warum — und wie wir sie schützen."
      meta={['Gemäß DSGVO & BDSG', 'Stand 24. Dezember 2026']}
      sections={sections}
      contact={{
        aside: 'Sie möchten Ihre Rechte ausüben oder haben Fragen? Melden Sie sich.',
        eyebrow: 'Datenschutz-Team',
        heading: <>Ihre Daten, Ihre Wahl</>,
        email: 'info@enunas.com',
        hours: 'Antwort binnen 5 Werktagen',
      }}
    />
  )
}
