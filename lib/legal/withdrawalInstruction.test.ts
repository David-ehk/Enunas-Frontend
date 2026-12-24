import { describe, expect, it } from 'vitest'
import { MODEL_FORM, WITHDRAWAL_CONSEQUENCES, WITHDRAWAL_RIGHT } from './withdrawalInstruction'

// Anlage 1 and Anlage 2 EGBGB, version in force since 19 June 2026 (BGBl. 2026 I Nr. 28), copied
// from https://www.buzer.de/Anlage_1_EGBGB.htm on 2026-12-24. The model only protects the shop
// when its wording is untouched, so a failing line here means: change the text, not the test.
describe('withdrawal instruction (statutory model)', () => {
  it('states the right with the alternative for goods delivered separately', () => {
    expect(WITHDRAWAL_RIGHT[0]).toBe('Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.')
    expect(WITHDRAWAL_RIGHT[1]).toBe('Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag, an dem Sie oder ein von Ihnen benannter Dritter, der nicht der Beförderer ist, die letzte Ware in Besitz genommen haben bzw. hat.')
    expect(WITHDRAWAL_RIGHT[3]).toBe('Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden.')
  })

  it('names the seller with address, phone and e-mail, the form and the online function', () => {
    expect(WITHDRAWAL_RIGHT[2]).toBe(
      'Um Ihr Widerrufsrecht auszuüben, müssen Sie uns (David Emmanuel Hod Konan, Einzelunternehmen „Enunas“, Appenzellerstr. 113, 81475 München, Telefon: +49 176 40484134, E-Mail: info@enunas.com) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder eine E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. '
      + 'Sie können dafür das beigefügte Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist. '
      + 'Sie können Ihr Widerrufsrecht auch online unter https://www.enunas.com/widerruf ausüben. Wenn Sie diese Online-Funktion nutzen, übermitteln wir Ihnen auf einem dauerhaften Datenträger (z. B. durch eine E-Mail) unverzüglich eine Eingangsbestätigung mit Informationen zum Inhalt der Widerrufserklärung sowie dem Datum und der Uhrzeit ihres Eingangs.')
  })

  it('states refund, right to wait, return, postage and loss of value', () => {
    expect(WITHDRAWAL_CONSEQUENCES[0]).toBe('Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass Sie eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt haben), unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet. Wir können die Rückzahlung verweigern, bis wir die Waren wieder zurückerhalten haben oder bis Sie den Nachweis erbracht haben, dass Sie die Waren zurückgesandt haben, je nachdem, welches der frühere Zeitpunkt ist.')
    expect(WITHDRAWAL_CONSEQUENCES[1]).toMatch(/^Sie haben die Waren unverzüglich und in jedem Fall spätestens binnen vierzehn Tagen ab dem Tag, an dem Sie uns über den Widerruf dieses Vertrags unterrichten, an .+ zurückzusenden oder zu übergeben\. Die Frist ist gewahrt, wenn Sie die Waren vor Ablauf der Frist von vierzehn Tagen absenden\.$/)
    expect(WITHDRAWAL_CONSEQUENCES[2]).toBe('Sie tragen die unmittelbaren Kosten der Rücksendung der Waren.')
    expect(WITHDRAWAL_CONSEQUENCES[3]).toBe('Sie müssen für einen etwaigen Wertverlust der Waren nur aufkommen, wenn dieser Wertverlust auf einen zur Prüfung der Beschaffenheit, Eigenschaften und Funktionsweise der Waren nicht notwendigen Umgang mit ihnen zurückzuführen ist.')
  })

  it('carries the model form of Anlage 2', () => {
    expect(MODEL_FORM.intro).toBe('(Wenn Sie den Vertrag widerrufen wollen, dann füllen Sie bitte dieses Formular aus und senden Sie es zurück.)')
    expect(MODEL_FORM.to).toBe('An David Emmanuel Hod Konan, Einzelunternehmen „Enunas“, Appenzellerstr. 113, 81475 München, E-Mail: info@enunas.com:')
    expect(MODEL_FORM.fields).toEqual([
      'Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über den Kauf der folgenden Waren (*)/die Erbringung der folgenden Dienstleistung (*)',
      'Bestellt am (*)/erhalten am (*)',
      'Name des/der Verbraucher(s)',
      'Anschrift des/der Verbraucher(s)',
      'Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier)',
      'Datum',
    ])
    expect(MODEL_FORM.footnote).toBe('(*) Unzutreffendes streichen.')
  })
})
