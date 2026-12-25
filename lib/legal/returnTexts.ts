import { SERVICE_FACTS } from '@/app/constants'
import { SELLER } from '@/lib/legal/seller'

// The return texts customers read on the delivery page, in the FAQ and in their account. One
// source, because each of these pages once stated its own (unlawful) conditions.

/** A request, never a condition: § 361 (2) BGB allows no extra hurdle for a withdrawal. */
export const RETURN_CONDITION =
  'Du darfst die Ware anprobieren und prüfen, wie im Geschäft. Bitte sende sie möglichst mit Etikett und in der Originalverpackung zurück. Das ist keine Voraussetzung für deinen Widerruf. Für einen Wertverlust musst du nur aufkommen, wenn du die Ware mehr benutzt hast, als zum Prüfen nötig war.'

export const RETURN_POSTAGE =
  'Die Kosten der Rücksendung trägst du. Ist die Ware beschädigt, defekt oder nicht wie beschrieben, tragen wir sie.'

/** Enunas is the seller, so complaints never go to the brand. */
export const FAULTY_GOODS =
  `Ist ein Artikel beschädigt, defekt oder nicht wie beschrieben? Schreib uns an ${SELLER.email}. An die Marke musst du dich nicht wenden. Das gilt auch, wenn die 14 Tage für den Widerruf vorbei sind.`

/** Same start and same right to wait as in the withdrawal instruction. */
export const REFUND_TIME =
  `Nach deinem Widerruf erstatten wir dir den Betrag innerhalb von ${SERVICE_FACTS.refundDays} Tagen über deine ursprüngliche Zahlungsmethode. Die Frist beginnt, wenn dein Widerruf bei uns ankommt. Wir können mit der Erstattung warten, bis die Ware bei uns ist oder du die Rücksendung nachgewiesen hast.`
