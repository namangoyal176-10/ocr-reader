import { Download, ExternalLink, Play, Square, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Card'
import { DropZone, type QueuedFileItem } from '@/components/upload/DropZone'
import { getDocumentById } from '@/db/dexie'
import { formatBytes, formatDuration } from '@/lib/utils'
import { exportDocument } from '@/services/export'
import { runOcrPipeline } from '@/services/pipeline/pipelineRunner'
import { SUPPORTED_TESSERACT_LANGUAGES } from '@/services/pipeline/tesseractWorker'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import {
  clearCompletedBatch,
  enqueueBatchItems,
  removeBatchItem,
  setBatchRunning,
  updateBatchItem,
} from '@/store/slices/batchSlice'
import { setActiveDocument } from '@/store/slices/workspaceSlice'
import type { OcrMode } from '@/types/ocr'

export function BatchPage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const batch = useAppSelector((s) => s.batch)
  const settings = useAppSelector((s) => s.settings)
  const preprocessing = useAppSelector((s) => s.workspace.preprocessing)

  const [mode, setMode] = useState<OcrMode>(settings.defaultMode)
  const [language, setLanguage] = useState(settings.defaultLanguage)
  const fileMapRef = useRef<Map<string, File>>(new Map())
  const abortRef = useRef<AbortController | null>(null)

  const handleFilesAccepted = (queued: QueuedFileItem[]) => {
    const newItems = queued.map((q) => {
      fileMapRef.current.set(q.id, q.file)
      return {
        id: q.id,
        fileName: q.file.name,
        fileSize: q.file.size,
        mimeType: q.validation.mimeType,
        status: 'idle' as const,
        progress: 0,
        mode,
        language,
      }
    })
    dispatch(enqueueBatchItems(newItems))
  }

  const startBatch = async () => {
    const pending = batch.items.filter((i) => i.status === 'idle' || i.status === 'error')
    if (pending.length === 0) return

    const controller = new AbortController()
    abortRef.current = controller
    dispatch(setBatchRunning(true))

    for (const item of pending) {
      if (controller.signal.aborted) break
      const file = fileMapRef.current.get(item.id)
      if (!file) continue

      dispatch(updateBatchItem({ id: item.id, patch: { status: 'recognizing', progress: 5 } }))
      try {
        const doc = await runOcrPipeline({
          file,
          mode: item.mode,
          language: item.language,
          preprocessing,
          autoRecommendPreprocessing: settings.autoPreprocessRecommend,
          maxFileSizeMb: settings.maxFileSizeMb,
          maxPdfPages: settings.maxPdfPages,
          lowConfidenceThreshold: settings.lowConfidenceThreshold,
          backendUrl: settings.backendUrl,
          serverConsentGranted: settings.serverConsentGranted,
          signal: controller.signal,
          onProgress: (evt) => {
            dispatch(updateBatchItem({ id: item.id, patch: { progress: evt.progress } }))
          },
        })

        dispatch(
          updateBatchItem({
            id: item.id,
            patch: {
              status: 'completed',
              progress: 100,
              documentId: doc.id,
              confidence: doc.meanConfidence,
              wordCount: doc.totalWords,
              processingMs: doc.processingMs,
            },
          }),
        )
      } catch (err) {
        const aborted = (err as Error).name === 'AbortError'
        dispatch(
          updateBatchItem({
            id: item.id,
            patch: {
              status: aborted ? 'cancelled' : 'error',
              error: aborted ? 'Cancelled' : (err as Error).message,
            },
          }),
        )
        if (aborted) break
      }
    }

    dispatch(setBatchRunning(false))
    abortRef.current = null
  }

  const handleBatchExportTxt = async () => {
    const completed = batch.items.filter((i) => i.status === 'completed' && i.documentId)
    for (const item of completed) {
      const doc = await getDocumentById(item.documentId!)
      if (doc) await exportDocument(doc, 'txt', 'document')
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Batch Document Processing</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Queue multiple images or PDFs for sequential OCR processing and bulk export.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as OcrMode)}
            aria-label="Batch OCR mode"
            className="h-9 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs"
          >
            <option value="quick">Quick Scan (Local)</option>
            <option value="advanced">Advanced Scan (PaddleOCR)</option>
          </select>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Batch language"
            className="h-9 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs"
          >
            {SUPPORTED_TESSERACT_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <DropZone multiple maxSizeMb={settings.maxFileSizeMb} onFilesAccepted={handleFilesAccepted} compact />

      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold">Queue ({batch.items.length} files)</div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => dispatch(clearCompletedBatch())}>
              Clear Completed
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!batch.items.some((i) => i.status === 'completed')}
              onClick={handleBatchExportTxt}
            >
              <Download className="h-3.5 w-3.5" />
              Export All (.txt)
            </Button>
            {batch.isRunning ? (
              <Button variant="destructive" size="sm" onClick={() => abortRef.current?.abort()}>
                <Square className="h-3.5 w-3.5" />
                Stop Queue
              </Button>
            ) : (
              <Button
                size="sm"
                disabled={batch.items.length === 0}
                onClick={startBatch}
              >
                <Play className="h-3.5 w-3.5" />
                Start Batch
              </Button>
            )}
          </div>
        </div>

        {batch.items.length === 0 ? (
          <p className="py-8 text-center text-xs text-[var(--text-muted)]">
            No files in the batch queue yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {batch.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 py-3 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{item.fileName}</span>
                    <Badge
                      variant={
                        item.status === 'completed'
                          ? 'emerald'
                          : item.status === 'error'
                            ? 'red'
                            : 'neutral'
                      }
                    >
                      {item.status}
                    </Badge>
                  </div>
                  <div className="mt-1 flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                    <span>{formatBytes(item.fileSize)}</span>
                    {item.wordCount !== undefined && <span>{item.wordCount} words</span>}
                    {item.confidence !== undefined && <span>{item.confidence}% conf</span>}
                    {item.processingMs !== undefined && <span>{formatDuration(item.processingMs)}</span>}
                    {item.error && <span className="text-red-500">{item.error}</span>}
                  </div>
                  {item.status === 'recognizing' && (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {item.documentId && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        const doc = await getDocumentById(item.documentId!)
                        if (doc) {
                          dispatch(setActiveDocument(doc))
                          navigate('/workspace')
                        }
                      }}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => dispatch(removeBatchItem(item.id))}
                    aria-label={`Remove ${item.fileName}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
