/** Easter Sunday (Gregorian computus). */
function easter(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114
  return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1)
}

/** Holidays valid in every German state; regional ones are not counted. */
function isNationalHoliday(d: Date): boolean {
  const fixed = ['1-1', '5-1', '10-3', '12-25', '12-26']
  if (fixed.includes(`${d.getMonth() + 1}-${d.getDate()}`)) return true
  const sunday = easter(d.getFullYear())
  // Good Friday, Easter Monday, Ascension, Whit Monday.
  return [-2, 1, 39, 50].some(offset => {
    const h = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + offset)
    return h.getMonth() === d.getMonth() && h.getDate() === d.getDate()
  })
}

/** The day that lies this many working days (Mon–Fri, no national holiday) after `from`. */
export function deliveryDate(from: Date, days: number): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  let left = days
  while (left > 0) {
    d.setDate(d.getDate() + 1)
    if (d.getDay() !== 0 && d.getDay() !== 6 && !isNationalHoliday(d)) left--
  }
  return d
}

export function formatDeliveryDate(d: Date): string {
  return new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }).format(d)
}

export function parseDeliveryDays(raw: string): number | null {
  const s = raw.trim()
  if (!/^\d+$/.test(s)) return null
  const n = Number(s)
  return n >= 1 && n <= 60 ? n : null
}
