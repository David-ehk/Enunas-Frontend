/** The names listed after `marker` in a backend message ("... missing: a, b"); [] when it is absent. */
export function namesAfter(message: string, marker: string): string[] {
  const i = message.indexOf(marker)
  if (i < 0) return []
  return message.slice(i + marker.length).split(',').map(s => s.trim()).filter(Boolean)
}
