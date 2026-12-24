export default function CookieRichtlinienPage() {
  return (
    <div className="bg-white min-h-screen">

      {/* Hero */}
      <section className="px-6 pt-24 pb-20 text-center border-b border-[#E8E8E8]">
        <p
          className="text-[10px] uppercase tracking-[0.25em] text-[#6B6B6B] mb-6"
          style={{ fontFamily: 'var(--font-league-spartan)' }}
        >
          Datenschutz
        </p>
        <h1
          className="text-4xl lg:text-[52px] font-light text-[#0A0A0A] leading-[1.15]"
          style={{ fontFamily: 'var(--font-Cormorant-Garamond)' }}
        >
          Cookie-Richtlinien
        </h1>
      </section>

      {/* Content */}
      <section className="max-w-2xl mx-auto px-6 py-20 lg:py-28">
        <div
          className="text-[13px] leading-[1.8] text-[#2D2D2D]"
          style={{ fontFamily: 'var(--font-league-spartan)' }}
        >

          <div className="border-b border-[#E8E8E8] pb-10 mb-10">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#6B6B6B] mb-4">
              Was sind Cookies?
            </p>
            <p>
              Cookies sind kleine Textdateien, die beim Besuch unserer Website auf Ihrem Gerät gespeichert werden.
              Daneben kann eine Website Angaben im lokalen Speicher Ihres Browsers ablegen.
            </p>
          </div>

          <div className="border-b border-[#E8E8E8] pb-10 mb-10">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#6B6B6B] mb-4">
              Notwendiger Speicher im Browser
            </p>
            <p>
              Wir speichern Warenkorb, Merkliste, Anmeldung, letzte Suchen und Angaben zu einer laufenden
              Bestellung lokal in Ihrem Browser. Ohne diesen Speicher funktioniert der Shop nicht
              (§ 25 Abs. 2 Nr. 2 TDDDG).
            </p>
          </div>

          <div className="border-b border-[#E8E8E8] pb-10 mb-10">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#6B6B6B] mb-4">
              Analyse-Cookies
            </p>
            <p>
              Wir setzen keine Analyse- oder Werbe-Cookies ein. Falls wir die Nutzung der Website messen,
              speichern wir dafür keine Angaben auf Ihrem Gerät. Es wird nur beim Start ein Testwert
              geschrieben und sofort wieder gelöscht, um zu prüfen, ob der Speicher verfügbar ist.
            </p>
          </div>

          <div className="border-b border-[#E8E8E8] pb-10 mb-10">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#6B6B6B] mb-4">
              Cookies von Google
            </p>
            <p>
              Für die Anmeldung mit Google und für Adressvorschläge im Bestellvorgang lädt Ihr Browser Skripte
              von Google. Google kann dabei eigene Cookies setzen oder lesen. Mehr dazu steht in unserer{' '}
              <a
                href="/datenschutzerklaerung"
                className="underline underline-offset-4 hover:text-[#370E4D] transition-colors duration-200"
              >
                Datenschutzerklärung
              </a>.
            </p>
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#6B6B6B] mb-4">
              Gespeicherte Angaben löschen
            </p>
            <p>
              Sie können alle gespeicherten Angaben jederzeit in Ihrem Browser löschen. Eine Übersicht finden Sie auf der Seite{' '}
              <a
                href="/cookie-einstellungen"
                className="underline underline-offset-4 hover:text-[#370E4D] transition-colors duration-200"
              >
                Cookie-Einstellungen
              </a>.
            </p>
          </div>

        </div>
      </section>

    </div>
  )
}
