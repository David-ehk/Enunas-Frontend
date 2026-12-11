// PStTG report (admin): the report year the view opens with and the years it offers.

/** Before February the previous year is still being filed, otherwise the current one. */
export function defaultReportYear(now: Date = new Date()): number {
  return now.getMonth() < 1 ? now.getFullYear() - 1 : now.getFullYear()
}

/** Current year and the two before it, newest first. */
export function reportYears(now: Date = new Date()): number[] {
  const y = now.getFullYear()
  return [y, y - 1, y - 2]
}
