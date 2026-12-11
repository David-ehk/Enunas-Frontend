'use client'

import { useState } from 'react'
import { FileUp, Sparkles } from 'lucide-react'
import { sizeChartApi, sizeChartErrorMessage, uploadError } from '@/lib/api/modules/sizeChartApi'
import type { SizeChartDraft } from '@/lib/sizeChart'
import { INPUT, LABEL, BTN_PRIMARY, BTN_GHOST } from '../products/constants'

const FONT = { fontFamily: 'var(--font-league-spartan)' }
const MAX_TEXT = 20_000

interface Props {
  onDraft: (draft: SizeChartDraft) => void
  onManual: () => void
  onCancel: () => void
}

/** Reads a size guide the brand already has (photo, PDF or text) into a draft they then correct. */
export default function ChartImport({ onDraft, onManual, onCancel }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Exactly one of the two goes to the backend: a chosen file wins over pasted text.
  const ready = !!file || text.trim().length > 0

  function pick(f: File | null) {
    setError(f ? uploadError(f) : null)
    setFile(f && !uploadError(f) ? f : null)
  }

  async function run() {
    setBusy(true); setError(null)
    try {
      onDraft(await sizeChartApi.extract(file ? { file } : { text: text.trim() }))
    } catch (e) {
      setError(sizeChartErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bg-white border border-[#E8E8E8] p-6 space-y-5 max-w-2xl">
      <div>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-[#0A0A0A]" style={FONT}>
          <Sparkles className="w-4 h-4 text-[#370E4D]" aria-hidden /> Größentabelle mit KI einlesen
        </p>
        <p className="text-[12px] text-[#6B6B6B] mt-1.5 leading-relaxed" style={FONT}>
          Lade ein Foto, einen Screenshot oder ein PDF deiner Größentabelle hoch, oder füge den Text ein.
          Du bekommst einen Entwurf, den du prüfst und korrigierst. Gespeichert wird erst, wenn du es bestätigst.
        </p>
      </div>

      <div>
        <label htmlFor="chart-file" className={LABEL} style={FONT}>Datei (PNG, JPG, WebP oder PDF, bis 10 MB)</label>
        <label
          htmlFor="chart-file"
          className="flex items-center gap-3 border border-dashed border-[#C0C0BC] px-4 py-5 cursor-pointer hover:border-[#370E4D] transition-colors duration-200"
        >
          <FileUp className="w-5 h-5 text-[#6B6B6B]" aria-hidden />
          <span className="text-[12px] text-[#2D2D2D]" style={FONT}>{file ? file.name : 'Datei auswählen'}</span>
        </label>
        <input
          id="chart-file" type="file" className="sr-only" disabled={busy}
          accept="image/png,image/jpeg,image/webp,application/pdf"
          onChange={e => pick(e.target.files?.[0] ?? null)}
        />
      </div>

      <div>
        <label htmlFor="chart-text" className={LABEL} style={FONT}>Oder Text einfügen</label>
        <textarea
          id="chart-text" rows={5} className={INPUT} style={{ ...FONT, resize: 'vertical' }}
          value={text} maxLength={MAX_TEXT} disabled={busy || !!file}
          onChange={e => setText(e.target.value)}
          placeholder={'S  Brust 88–95  Taille 74–81\nM  Brust 96–103  Taille 82–89'}
        />
        {file && <p className="text-[11px] text-[#6B6B6B] mt-1" style={FONT}>Die Datei wird verwendet. Entferne sie, um Text einzufügen.</p>}
      </div>

      {error && <p role="alert" className="text-[12px] text-[#8B1E3F]" style={FONT}>{error}</p>}
      {busy && (
        <p role="status" className="flex items-center gap-2.5 text-[12px] text-[#6B6B6B]" style={FONT}>
          <span className="w-4 h-4 rounded-full border-2 border-[#E8E8E8] border-t-[#370E4D] animate-spin" />
          Die KI liest deine Tabelle. Das kann bis zu einer Minute dauern.
        </p>
      )}

      <div className="flex items-center gap-3 flex-wrap">
        <button type="button" onClick={run} disabled={!ready || busy} className={BTN_PRIMARY} style={{ background: '#370E4D', ...FONT }}>
          {busy ? 'Liest…' : 'Einlesen'}
        </button>
        {file && <button type="button" onClick={() => pick(null)} disabled={busy} className={BTN_GHOST} style={FONT}>Datei entfernen</button>}
        <button type="button" onClick={onManual} disabled={busy} className={BTN_GHOST} style={FONT}>Von Hand eingeben</button>
        <button type="button" onClick={onCancel} disabled={busy} className={BTN_GHOST} style={FONT}>Abbrechen</button>
      </div>
    </div>
  )
}
