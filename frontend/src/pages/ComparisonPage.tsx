import { Play } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Card'
import { DropZone, type QueuedFileItem } from '@/components/upload/DropZone'
import { formatDuration } from '@/lib/utils'
import { runOcrPipeline } from '@/services/pipeline/pipelineRunner'
import { SUPPORTED_TESSERACT_LANGUAGES } from '@/services/pipeline/tesseractWorker'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { setConsentModalOpen } from '@/store/slices/uiSlice'
import type { OcrDocument } from '@/types/ocr'

export function ComparisonPage() {
  const dispatch = useAppDispatch()
  const settings = useAppSelector((s) => s.settings)
  const preprocessing = useAppSelector((s) => s.workspace.preprocessing)

  const [item, setItem] = useState<QueuedFileItem | null>(null)
  const [language, setLanguage] = useState(settings.defaultLanguage)
  const [quickDoc, setQuickDoc] = useState<OcrDocument | null>(null)
  const [advDoc, setAdvDoc] = useState<OcrDocument | null>(null)
  const [running, setRunning] = useState(false)
  const [advError, setAdvError] = useState<string | null>(null)

  const runComparison = async () => {
    if (!item) return
    if (!settings.serverConsentGranted) {
      dispatch(setConsentModalOpen(true))
      return
    }
    setRunning(true)
    setAdvError(null)
    setQuickDoc(null)
    setAdvDoc(null)

    try {
      const q = await runOcrPipeline({
        file: item.file,
        mode: 'quick',
        language,
        preprocessing,
      })
      setQuickDoc(q)
    } catch (err) {
      setAdvError(`Quick Scan error: ${(err as Error).message}`)
    }

    try {
      const a = await runOcrPipeline({
        file: item.file,
        mode: 'advanced',
        language,
        preprocessing,
        backendUrl: settings.backendUrl,
        serverConsentGranted: settings.serverConsentGranted,
      })
      setAdvDoc(a)
    } catch (err) {
      setAdvError((err as Error).message)
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Side-by-Side OCR Engine Comparison</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Benchmark Quick Scan (Tesseract.js) against Advanced Scan (PaddleOCR) on the same
            document.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Comparison language"
            className="h-9 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs"
          >
            {SUPPORTED_TESSERACT_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
          <Button disabled={!item || running} onClick={runComparison}>
            <Play className="h-4 w-4" />
            {running ? 'Comparing...' : 'Run Comparison'}
          </Button>
        </div>
      </div>

      <DropZone
        multiple={false}
        compact
        maxSizeMb={settings.maxFileSizeMb}
        onFilesAccepted={(items) => setItem(items[0] ?? null)}
      />

      {advError && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-700 dark:text-amber-300">
          {advError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {[
          { title: 'Quick Scan (Tesseract.js)', doc: quickDoc },
          { title: 'Advanced Scan (PaddleOCR)', doc: advDoc },
        ].map((panel) => (
          <Card key={panel.title} className="flex h-[460px] flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-default)] px-4 py-3">
              <h2 className="text-sm font-semibold">{panel.title}</h2>
              {panel.doc && (
                <div className="flex items-center gap-2 text-xs">
                  <Badge variant="emerald">{panel.doc.meanConfidence}%</Badge>
                  <Badge variant="neutral">{panel.doc.totalWords} words</Badge>
                  <Badge variant="neutral">{formatDuration(panel.doc.processingMs)}</Badge>
                </div>
              )}
            </div>
            <pre className="flex-1 overflow-auto whitespace-pre-wrap p-4 font-sans text-xs leading-relaxed text-[var(--text-primary)]">
              {panel.doc
                ? panel.doc.pages.map((p) => p.text).join('\n\n')
                : 'Upload a file and click Run Comparison to inspect output.'}
            </pre>
          </Card>
        ))}
      </div>
    </div>
  )
}
