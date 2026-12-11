import type { SafetyRowContent } from '@/lib/productSafety'

const labelStyle = {
  fontFamily: 'var(--font-league-spartan)',
  fontSize: '11px',
  letterSpacing: '0.15em',
  textTransform: 'uppercase' as const,
  color: '#6B6B6B',
  marginBottom: '6px',
}

const textStyle = {
  fontFamily: 'var(--font-Cormorant-Garamond)',
  fontSize: '16px',
  lineHeight: 1.7,
  color: '#2D2D2D',
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: '16px' }}>
      <p style={labelStyle}>{label}</p>
      {children}
    </div>
  )
}

export default function ProductSafetyRow({ content }: { content: SafetyRowContent }) {
  return (
    <div>
      {content.manufacturer.length > 0 && (
        <Group label="Hersteller">
          {content.manufacturer.map((line, i) => <p key={`${i}-${line}`} style={textStyle}>{line}</p>)}
        </Group>
      )}
      {content.euResponsible && (
        <Group label="Verantwortliche Person in der EU">
          {content.euResponsible.map((line, i) => <p key={`${i}-${line}`} style={textStyle}>{line}</p>)}
        </Group>
      )}
      {content.safetyInformation && (
        <Group label="Sicherheitshinweise">
          <p style={{ ...textStyle, whiteSpace: 'pre-line' }}>{content.safetyInformation}</p>
        </Group>
      )}
      {content.sku && <p style={textStyle}>Artikelnummer: {content.sku}</p>}
    </div>
  )
}
