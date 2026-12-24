/** A backend timestamp as a moment in time. It is UTC even when it carries no zone. */
export function backendTime(iso: string): Date {
  return new Date(/Z$|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`)
}
