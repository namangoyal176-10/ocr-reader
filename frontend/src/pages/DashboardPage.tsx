import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowRight,
  Clock,
  Cpu,
  FileText,
  GitCompare,
  Layers,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge, Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { DropZone, type QueuedFileItem } from '@/components/upload/DropZone'
import { db } from '@/db/dexie'
import { formatBytes, formatDuration } from '@/lib/utils'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { setActiveDocument } from '@/store/slices/workspaceSlice'

export function DashboardPage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const settings = useAppSelector((s) => s.settings)

  const docs = useLiveQuery(() => db.documents.orderBy('updatedAt').reverse().toArray(), []) ?? []

  const totalDocs = docs.length
  const totalWords = docs.reduce((acc, d) => acc + (d.totalWords || 0), 0)
  const avgConfidence =
    totalDocs > 0
      ? Math.round((docs.reduce((acc, d) => acc + (d.meanConfidence || 0), 0) / totalDocs) * 10) / 10
      : null

  const handleQuickUpload = (items: QueuedFileItem[]) => {
    if (items.length === 1) {
      navigate('/scan', { state: { initialFile: items[0].file } })
    } else if (items.length > 1) {
      navigate('/batch')
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      {/* Hero Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge variant="emerald" className="mb-2">
            <ShieldCheck className="h-3 w-3" />
            Privacy-First Document Intelligence
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Convert documents into structured, editable text
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Run instant local OCR in your browser or use PaddleOCR for complex multi-column layouts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => navigate('/batch')}>
            <Layers className="h-4 w-4" />
            Batch Queue
          </Button>
          <Button onClick={() => navigate('/scan')}>
            <Sparkles className="h-4 w-4" />
            New Scan
          </Button>
        </div>
      </div>

      {/* Prominent Upload Area */}
      <DropZone maxSizeMb={settings.maxFileSizeMb} onFilesAccepted={handleQuickUpload} />

      {/* OCR Mode Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card
          onClick={() => navigate('/scan', { state: { preferredMode: 'quick' } })}
          className="cursor-pointer p-5 transition-colors hover:border-emerald-500/50"
        >
          <div className="flex items-start justify-between">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Zap className="h-4 w-4" />
            </div>
            <Badge variant="emerald">100% Local · Offline Ready</Badge>
          </div>
          <h2 className="mt-3 text-base font-semibold">Quick Scan (Tesseract.js)</h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            Fast browser-based Web Worker OCR. Zero server uploads — your documents never leave
            your device.
          </p>
        </Card>

        <Card
          onClick={() => navigate('/scan', { state: { preferredMode: 'advanced' } })}
          className="cursor-pointer p-5 transition-colors hover:border-emerald-500/50"
        >
          <div className="flex items-start justify-between">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-primary)]">
              <Cpu className="h-4 w-4" />
            </div>
            <Badge variant="neutral">FastAPI + PaddleOCR</Badge>
          </div>
          <h2 className="mt-3 text-base font-semibold">Advanced Scan (PaddleOCR)</h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            Server-side layout analysis, text orientation detection, Hindi/English recognition, and
            complex table extraction.
          </p>
        </Card>
      </div>

      {/* Real Computed Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-xs font-medium text-[var(--text-muted)]">Documents Processed</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{totalDocs}</div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Stored locally in IndexedDB
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-[var(--text-muted)]">Total Words Extracted</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {totalWords.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Across all scanned pages
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-[var(--text-muted)]">Mean OCR Confidence</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {avgConfidence !== null ? `${avgConfidence}%` : '—'}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            {avgConfidence !== null
              ? 'Measured from actual engine outputs'
              : 'Process a document to measure'}
          </div>
        </Card>
      </div>

      {/* Recent Documents & Quick Actions */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Documents</h2>
            <Button variant="ghost" size="sm" onClick={() => navigate('/history')}>
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
          {docs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-[var(--text-muted)]">
              <FileText className="mb-2 h-7 w-7 opacity-40" />
              No documents processed yet. Drop a file above to begin.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-default)]">
              {docs.slice(0, 5).map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => {
                    dispatch(setActiveDocument(doc))
                    navigate('/workspace')
                  }}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-xs transition-colors hover:bg-[var(--bg-subtle)]/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-[var(--text-primary)]">{doc.name}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      <span className="uppercase">{doc.mode}</span>
                      <span>·</span>
                      <span>{doc.totalWords} words</span>
                      <span>·</span>
                      <span>{formatBytes(doc.fileSize)}</span>
                      <span>·</span>
                      <span>{formatDuration(doc.processingMs)}</span>
                    </div>
                  </div>
                  <Badge variant={doc.meanConfidence >= 85 ? 'emerald' : 'amber'}>
                    {doc.meanConfidence}%
                  </Badge>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 text-sm font-semibold">Quick Actions</h2>
          <div className="space-y-2">
            <Button
              variant="secondary"
              className="w-full justify-start"
              onClick={() => navigate('/compare')}
            >
              <GitCompare className="h-4 w-4 text-emerald-500" />
              Compare Quick vs Advanced OCR
            </Button>
            <Button
              variant="secondary"
              className="w-full justify-start"
              onClick={() => navigate('/history')}
            >
              <Clock className="h-4 w-4 text-emerald-500" />
              Search Document History
            </Button>
            <Button
              variant="secondary"
              className="w-full justify-start"
              onClick={() => navigate('/batch')}
            >
              <Layers className="h-4 w-4 text-emerald-500" />
              Start Batch Processing
            </Button>
          </div>
          <div className="mt-4 rounded-lg bg-[var(--bg-subtle)] p-3 text-[11px] text-[var(--text-secondary)]">
            <div className="font-medium text-[var(--text-primary)]">Tip: Keyboard Shortcuts</div>
            <p className="mt-1">
              Press <kbd className="rounded border px-1 font-mono">Ctrl/Cmd+V</kbd> anywhere on
              upload screens to paste a screenshot, or <kbd className="rounded border px-1 font-mono">?</kbd> for all shortcuts.
            </p>
          </div>
        </Card>
      </div>
    </div>
  )
}
