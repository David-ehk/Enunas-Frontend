export type IdentityRow = { label: string; value: string | null | undefined; mono?: boolean }

// Read-only label/value cells for the admin brand detail grid. Empty values are skipped.
export default function BrandIdentityRows({ rows }: { rows: IdentityRow[] }) {
  return (
    <>
      {rows.filter(r => r.value).map(r => (
        <div key={r.label}>
          <p className="text-[10px] uppercase tracking-[0.10em] text-[#9B9B9B] font-medium mb-1"
            style={{ fontFamily: 'var(--font-league-spartan)' }}>{r.label}</p>
          <p className={`${r.mono ? 'font-mono ' : ''}text-[12px] text-[#0A0A0A]`}>{r.value}</p>
        </div>
      ))}
    </>
  )
}
