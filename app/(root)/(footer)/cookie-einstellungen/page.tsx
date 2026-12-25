export default function CookieEinstellungenPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-16 lg:py-24">
      <p
        className="text-[10px] uppercase tracking-[0.2em] text-[#6B6B6B] mb-4"
        style={{ fontFamily: 'var(--font-league-spartan)' }}
      >
        Datenschutz
      </p>
      <h1
        className="text-3xl lg:text-4xl font-light text-[#0A0A0A] mb-6"
        style={{ fontFamily: 'var(--font-Cormorant-Garamond)' }}
      >
        Cookie-Einstellungen
      </h1>

      <p
        className="text-[14px] text-[#2D2D2D] leading-relaxed mb-12 max-w-2xl"
        style={{ fontFamily: 'var(--font-league-spartan)' }}
      >
        Wir setzen keine Analyse- oder Werbe-Cookies. Was der Shop zum Funktionieren braucht,
        speichern wir lokal in deinem Browser. Deshalb gibt es hier nichts einzustellen.
      </p>

      <div
        className="space-y-6 text-[14px] text-[#2D2D2D]"
        style={{ fontFamily: 'var(--font-league-spartan)' }}
      >
        <div className="border border-[#E8E8E8] p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.1em] text-[#0A0A0A] font-medium mb-1">Notwendiger Speicher im Browser</p>
              <p className="text-[13px] text-[#6B6B6B] leading-relaxed">
                Warenkorb, Merkliste, Anmeldung, letzte Suchen und laufende Bestellung. Du kannst
                diese Daten jederzeit in den Einstellungen deines Browsers löschen. Der Warenkorb
                ist dann leer und du musst dich neu anmelden.
              </p>
            </div>
            <span
              className="text-[10px] uppercase tracking-[0.1em] text-[#1A5A3C] flex-shrink-0 ml-6"
            >
              Aktiv
            </span>
          </div>
        </div>

        <div className="border border-[#E8E8E8] p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.1em] text-[#0A0A0A] font-medium mb-1">Reichweitenmessung</p>
              <p className="text-[13px] text-[#6B6B6B] leading-relaxed">
                Falls wir die Nutzung der Website messen, dann ohne Cookies und ohne Verknüpfung mit
                deinem Konto. Auf deinem Gerät bleibt dafür nichts gespeichert. Nur beim Start wird ein
                Testwert geschrieben und sofort wieder gelöscht. Welche Ereignisse wir dann messen,
                steht in der <a href="/datenschutzerklaerung#c" className="underline underline-offset-4 hover:text-[#370E4D] transition-colors duration-200">Datenschutzerklärung</a>.
              </p>
            </div>
            <span
              className="text-[10px] uppercase tracking-[0.1em] text-[#6B6B6B] flex-shrink-0 ml-6 text-right"
            >
              Cookielos
            </span>
          </div>
        </div>

        <div className="border border-[#E8E8E8] p-6">
          <p className="text-[11px] uppercase tracking-[0.1em] text-[#0A0A0A] font-medium mb-1">Google</p>
          <p className="text-[13px] text-[#6B6B6B] leading-relaxed">
            Auf den Anmeldeseiten lädt dein Browser ein Skript für die Anmeldung mit Google. Bei der
            Eingabe einer Lieferadresse lädt er ein Skript für die Adressvorschläge. Google kann
            dabei eigene Cookies setzen oder lesen.
          </p>
        </div>

        <div className="border border-[#E8E8E8] p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.1em] text-[#0A0A0A] font-medium mb-1">Marketing-Cookies</p>
              <p className="text-[13px] text-[#6B6B6B] leading-relaxed">
                Wir setzen keine Marketing- oder Werbe-Cookies ein.
              </p>
            </div>
            <span
              className="text-[10px] uppercase tracking-[0.1em] text-[#6B6B6B] flex-shrink-0 ml-6"
            >
              Keine
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
