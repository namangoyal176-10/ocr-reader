import { AlertCircle, Play, ShieldAlert, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { BeforeAfterSlider } from '@/components/preprocessing/BeforeAfterSlider'
import { PreprocessingPanel } from '@/components/preprocessing/PreprocessingPanel'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Card'
import { DropZone, FileMetadataRow, type QueuedFileItem } from '@/components/upload/DropZone'
import { fileToDataUrl, validateDocumentFile } from '@/services/pipeline/fileValidator'
import { getPdfPageCount, inspectAndRenderPdf } from '@/services/pipeline/pdfProcessor'
import { runOcrPipeline } from '@/services/pipeline/pipelineRunner'
import { preprocessImageDataUrl } from '@/services/pipeline/preprocessor'
import {
  assessImageQuality,
  recommendPreprocessingFromQuality,
} from '@/services/pipeline/qualityAssessor'
import { SUPPORTED_TESSERACT_LANGUAGES } from '@/services/pipeline/tesseractWorker'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { setConsentModalOpen, pushToast } from '@/store/slices/uiSlice'
import {
  resetPreprocessing,
  setActiveDocument,
  updatePreprocessing,
} from '@/store/slices/workspaceSlice'
import type { ImageQualityMetrics, OcrMode } from '@/types/ocr'
import type { PipelineProgressEvent } from '@/types/pipeline'

export function NewScanPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const dispatch = useAppDispatch()
  const settings = useAppSelector((s) => s.settings)
  const preprocessing = useAppSelector((s) => s.workspace.preprocessing)

  const state = (location.state as { initialFile?: File; preferredMode?: OcrMode } | null) ?? null

  const [queuedItem, setQueuedItem] = useState<QueuedFileItem | null>(null)
  const [mode, setMode] = useState<OcrMode>(state?.preferredMode ?? settings.defaultMode)
  const [language, setLanguage] = useState<string>(settings.defaultLanguage)
  const [pageRangeInput, setPageRangeInput] = useState<string>('')
  const [previewOriginalUrl, setPreviewOriginalUrl] = useState<string | null>(null)
  const [previewProcessedUrl, setPreviewProcessedUrl] = useState<string | null>(null)
  const [quality, setQuality] = useState<ImageQualityMetrics | undefined>(undefined)
  const [progress, setProgress] = useState<PipelineProgressEvent | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const abortRef = useRef<AbortController | null>(null)

  // Handle file passed from Dashboard
  useEffect(() => {
    if (!state?.initialFile) return
    const loadInitial = async () => {
      const f = state.initialFile!
      const validation = await validateDocumentFile(f, settings.maxFileSizeMb)
      if (!validation.valid) return
      const pageCount = validation.isPdf ? await getPdfPageCount(f) : 1
      setQueuedItem({ id: crypto.randomUUID(), file: f, validation, pageCount })
    }
    void loadInitial()
  }, [state?.initialFile, settings.maxFileSizeMb])

  // Generate preview & quality metrics when file changes
  useEffect(() => {
    if (!queuedItem) {
      setPreviewOriginalUrl(null)
      setPreviewProcessedUrl(null)
      setQuality(undefined)
      return
    }
    let cancelled = false
    const prepare = async () => {
      let dataUrl: string
      if (queuedItem.validation.isPdf) {
        const first = await inspectAndRenderPdf(queuedItem.file, { selectedPages: [1], renderScale: 1.5 })
        dataUrl = first[0]?.imageDataUrl ?? ''
      } else {
        dataUrl = await fileToDataUrl(queuedItem.file)
      }
      if (cancelled || !dataUrl) return
      setPreviewOriginalUrl(dataUrl)
      const q = await assessImageQuality(dataUrl)
      if (!cancelled) setQuality(q)
    }
    void prepare()
    return () => {
      cancelled = true
    }
  }, [queuedItem])

  // Live preprocessing preview update
  useEffect(() => {
    if (!previewOriginalUrl) return
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const res = await preprocessImageDataUrl(previewOriginalUrl, preprocessing)
        if (!cancelled) setPreviewProcessedUrl(res.dataUrl)
      } catch {
        // ignore transient errors
      }
    }, 150)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [previewOriginalUrl, preprocessing])

  const parsePageRange = (input: string, maxPages: number): number[] | undefined => {
    const trimmed = input.trim()
    if (!trimmed) return undefined
    const pages = new Set<number>()
    for (const part of trimmed.split(',')) {
      const range = part.trim().split('-').map(Number)
      if (range.length === 1 && Number.isInteger(range[0]) && range[0] >= 1 && range[0] <= maxPages) {
        pages.add(range[0])
      } else if (
        range.length === 2 &&
        Number.isInteger(range[0]) &&
        Number.isInteger(range[1])
      ) {
        for (let p = Math.max(1, range[0]); p <= Math.min(maxPages, range[1]); p++) {
          pages.add(p)
        }
      }
    }
    return pages.size > 0 ? Array.from(pages).sort((a, b) => a - b) : undefined
  }

  const handleRunOcr = async () => {
    if (!queuedItem) return
    setError(null)

    if ((mode === 'advanced' || mode === 'handwriting') && !settings.serverConsentGranted) {
      dispatch(setConsentModalOpen(true))
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    setIsRunning(true)

    try {
      const selectedPages = queuedItem.validation.isPdf
        ? parsePageRange(pageRangeInput, queuedItem.pageCount)
        : undefined

      const doc = await runOcrPipeline({
        file: queuedItem.file,
        mode,
        language,
        preprocessing,
        autoRecommendPreprocessing: settings.autoPreprocessRecommend,
        selectedPages,
        maxFileSizeMb: settings.maxFileSizeMb,
        maxPdfPages: settings.maxPdfPages,
        lowConfidenceThreshold: settings.lowConfidenceThreshold,
        backendUrl: settings.backendUrl,
        serverConsentGranted: settings.serverConsentGranted,
        signal: controller.signal,
        onProgress: setProgress,
      })

      dispatch(setActiveDocument(doc))
      dispatch(
        pushToast({
          title: 'OCR Completed',
          description: `${doc.name} — ${doc.totalWords} words (${doc.meanConfidence}% confidence)`,
          variant: 'success',
        }),
      )
      navigate('/workspace')
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setError('Processing was cancelled.')
      } else {
        setError((err as Error).message || 'OCR processing failed.')
      }
    } finally {
      setIsRunning(false)
      abortRef.current = null
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-semibold">New Document Scan</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Upload an image or PDF, tune preprocessing, and run local or server-side OCR.
        </p>
      </div>

      <DropZone
        multiple={false}
        compact={Boolean(queuedItem)}
        maxSizeMb={settings.maxFileSizeMb}
        onFilesAccepted={(items) => setQueuedItem(items[0] ?? null)}
      />

      {queuedItem && (
        <div className="space-y-6">
          <FileMetadataRow item={queuedItem} onRemove={() => setQueuedItem(null)} />

          {/* Engine & Language Controls */}
          <Card className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                OCR Engine Mode
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as OcrMode)}
                className="h-9 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs outline-none focus:border-emerald-500"
              >
                <option value="quick">Quick Scan (Local Tesseract.js)</option>
                <option value="advanced">Advanced Scan (Backend PaddleOCR)</option>
                <option value="handwriting">Handwriting (Experimental Backend)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Document Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="h-9 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs outline-none focus:border-emerald-500"
              >
                {SUPPORTED_TESSERACT_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            {queuedItem.validation.isPdf ? (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  PDF Pages (1–{queuedItem.pageCount})
                </label>
                <input
                  type="text"
                  value={pageRangeInput}
                  onChange={(e) => setPageRangeInput(e.target.value)}
                  placeholder="All pages (or e.g. 1-3, 5)"
                  className="h-9 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs outline-none focus:border-emerald-500"
                />
              </div>
            ) : (
              <div className="flex items-end">
                <Badge variant={mode === 'quick' ? 'emerald' : 'amber'}>
                  {mode === 'quick'
                    ? 'Private: Processed in browser'
                    : settings.serverConsentGranted
                      ? 'Backend upload consented'
                      : 'Requires backend consent'}
                </Badge>
              </div>
            )}
          </Card>

          {(mode === 'advanced' || mode === 'handwriting') && !settings.serverConsentGranted && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>
                  {mode === 'handwriting' ? 'Experimental Handwriting' : 'Advanced Scan'} sends this
                  file to {settings.backendUrl}. Grant explicit consent to proceed.
                </span>
              </div>
              <Button size="sm" variant="secondary" onClick={() => dispatch(setConsentModalOpen(true))}>
                Review Consent
              </Button>
            </div>
          )}

          {/* Before / After Comparison Slider */}
          {previewOriginalUrl && previewProcessedUrl && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                Interactive Preprocessing Preview (Drag slider to compare)
              </div>
              <BeforeAfterSlider beforeUrl={previewOriginalUrl} afterUrl={previewProcessedUrl} />
            </div>
          )}

          {/* Preprocessing Controls */}
          <Card className="p-4">
            <PreprocessingPanel
              config={preprocessing}
              quality={quality}
              onChange={(patch) => dispatch(updatePreprocessing(patch))}
              onReset={() => dispatch(resetPreprocessing())}
              onAutoRecommend={() => {
                if (quality) {
                  dispatch(
                    updatePreprocessing(recommendPreprocessingFromQuality(quality, preprocessing)),
                  )
                }
              }}
            />
          </Card>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Progress & Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <div className="min-w-[220px] flex-1">
              {isRunning && progress ? (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[var(--text-primary)]">{progress.message}</span>
                    <span className="font-mono text-[var(--text-secondary)]">{progress.progress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-150 dark:bg-emerald-500"
                      style={{ width: `${progress.progress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <span className="text-xs text-[var(--text-secondary)]">
                  Ready to extract text from {queuedItem.file.name}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isRunning ? (
                <Button variant="destructive" onClick={() => abortRef.current?.abort()}>
                  <Square className="h-3.5 w-3.5" />
                  Cancel
                </Button>
              ) : (
                <Button size="lg" onClick={handleRunOcr}>
                  <Play className="h-4 w-4" />
                  Run OCR
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
