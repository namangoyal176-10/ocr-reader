import { FileText, Receipt, Table2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Card'
import { DocumentViewer } from '@/components/workspace/DocumentViewer'
import { TextEditorPanel } from '@/components/workspace/TextEditorPanel'
import { saveDocumentToHistory } from '@/db/dexie'
import { cn, formatDuration } from '@/lib/utils'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import {
  editPageText,
  redoPageText,
  setActivePageNumber,
  setOverlayMode,
  setRotationDeg,
  setSelectedWordId,
  setZoom,
  undoPageText,
} from '@/store/slices/workspaceSlice'

export function WorkspacePage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const workspace = useAppSelector((s) => s.workspace)
  const settings = useAppSelector((s) => s.settings)

  const [mobileTab, setMobileTab] = useState<'document' | 'text'>('text')
  const [showPreprocessed, setShowPreprocessed] = useState(false)
  const [showInsights, setShowInsights] = useState(false)

  const doc = workspace.activeDocument
  const currentPage =
    doc?.pages.find((p) => p.pageNumber === workspace.activePageNumber) ?? doc?.pages[0]

  // Auto-save edits to IndexedDB
  useEffect(() => {
    if (!doc) return
    const timer = setTimeout(() => {
      void saveDocumentToHistory(doc)
    }, 600)
    return () => clearTimeout(timer)
  }, [doc])

  // Keyboard shortcuts for Undo/Redo/Zoom
  useEffect(() => {
    if (!doc || !currentPage) return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault()
          dispatch(redoPageText(currentPage.pageNumber))
        } else {
          e.preventDefault()
          dispatch(undoPageText(currentPage.pageNumber))
        }
      } else if (e.key === '+' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        dispatch(setZoom(workspace.zoom + 0.15))
      } else if (e.key === '-' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        dispatch(setZoom(workspace.zoom - 0.15))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [currentPage, dispatch, doc, workspace.zoom])

  if (!doc || !currentPage) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center">
        <FileText className="mb-3 h-10 w-10 text-[var(--text-muted)] opacity-50" />
        <h2 className="text-base font-semibold">No Active Document</h2>
        <p className="mt-1 max-w-sm text-xs text-[var(--text-secondary)]">
          Scan a new document or open one from Document History to inspect bounding boxes and edit
          extracted text.
        </p>
        <div className="mt-4 flex gap-2">
          <Button onClick={() => navigate('/scan')}>New Scan</Button>
          <Button variant="secondary" onClick={() => navigate('/history')}>
            Open History
          </Button>
        </div>
      </div>
    )
  }

  const hist = workspace.textHistory[currentPage.pageNumber]
  const canUndo = Boolean(hist && hist.past.length > 0)
  const canRedo = Boolean(hist && hist.future.length > 0)

  return (
    <div className="flex h-full flex-col overflow-hidden p-3 sm:p-4">
      {/* Header Metadata Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="max-w-xs truncate text-sm font-semibold sm:max-w-md">{doc.name}</h1>
          <Badge variant="emerald" className="uppercase">
            {doc.mode}
          </Badge>
          <Badge variant="neutral" className="capitalize">
            {doc.documentType}
          </Badge>
          <span className="text-xs text-[var(--text-muted)]">
            {formatDuration(doc.processingMs)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {(doc.extractedFields || currentPage.tables.length > 0) && (
            <Button
              size="sm"
              variant={showInsights ? 'default' : 'secondary'}
              onClick={() => setShowInsights(!showInsights)}
            >
              {doc.extractedFields ? (
                <Receipt className="h-3.5 w-3.5" />
              ) : (
                <Table2 className="h-3.5 w-3.5" />
              )}
              Structured Data
            </Button>
          )}

          {/* Mobile Tab Switcher */}
          <div className="flex rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5 text-xs lg:hidden">
            <button
              type="button"
              onClick={() => setMobileTab('document')}
              className={cn(
                'rounded-md px-2.5 py-1 font-medium',
                mobileTab === 'document' && 'bg-[var(--bg-surface)] shadow-xs',
              )}
            >
              Document
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('text')}
              className={cn(
                'rounded-md px-2.5 py-1 font-medium',
                mobileTab === 'text' && 'bg-[var(--bg-surface)] shadow-xs',
              )}
            >
              Text
            </button>
          </div>
        </div>
      </div>

      {/* Structured Data Drawer (Tables / Receipt & Invoice Fields) */}
      {showInsights && (
        <Card className="mb-3 max-h-48 overflow-y-auto p-3 text-xs">
          {doc.extractedFields && (
            <div className="mb-3">
              <div className="mb-1.5 font-semibold text-[var(--text-primary)]">
                Extracted Receipt / Invoice Fields
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {Object.entries(doc.extractedFields).map(([k, v]) =>
                  v && typeof v === 'string' ? (
                    <div key={k} className="rounded bg-[var(--bg-subtle)] px-2.5 py-1.5">
                      <div className="text-[10px] uppercase text-[var(--text-muted)]">{k}</div>
                      <div className="truncate font-medium">{v}</div>
                    </div>
                  ) : null,
                )}
              </div>
            </div>
          )}
          {currentPage.tables.map((tbl) => (
            <div key={tbl.id} className="overflow-x-auto">
              <div className="mb-1 font-semibold">Detected Table (Page {tbl.pageNumber})</div>
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
                    {tbl.headers.map((h, i) => (
                      <th key={i} className="px-2 py-1 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tbl.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="border-b border-[var(--border-default)]">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-2 py-1">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </Card>
      )}

      {/* Main Split Workspace + Page Thumbnails */}
      <div className="flex min-h-0 flex-1 gap-3">
        {doc.pages.length > 1 && (
          <div className="hidden w-24 shrink-0 flex-col gap-2 overflow-y-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-2 sm:flex">
            {doc.pages.map((p) => (
              <button
                key={p.pageNumber}
                type="button"
                onClick={() => dispatch(setActivePageNumber(p.pageNumber))}
                className={cn(
                  'group flex flex-col items-center gap-1 rounded-lg border p-1 transition-colors',
                  p.pageNumber === currentPage.pageNumber
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-transparent hover:bg-[var(--bg-subtle)]',
                )}
              >
                <img
                  src={p.imageDataUrl}
                  alt={`Page ${p.pageNumber}`}
                  className="h-20 w-full rounded object-cover"
                />
                <span className="text-[10px] font-medium text-[var(--text-secondary)]">
                  Page {p.pageNumber}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-2">
          <div className={cn('min-h-0', mobileTab !== 'document' && 'hidden lg:block')}>
            <DocumentViewer
              page={currentPage}
              zoom={workspace.zoom}
              rotationDeg={workspace.rotationDeg}
              overlayMode={workspace.overlayMode}
              selectedWordId={workspace.selectedWordId}
              hoveredWordId={workspace.hoveredWordId}
              showPreprocessed={showPreprocessed}
              onZoomChange={(z) => dispatch(setZoom(z))}
              onRotate={(deg) => dispatch(setRotationDeg(deg))}
              onOverlayModeChange={(m) => dispatch(setOverlayMode(m))}
              onTogglePreprocessed={() => setShowPreprocessed(!showPreprocessed)}
              onSelectWord={(id) => dispatch(setSelectedWordId(id))}
            />
          </div>

          <div className={cn('min-h-0', mobileTab !== 'text' && 'hidden lg:block')}>
            <TextEditorPanel
              document={doc}
              page={currentPage}
              canUndo={canUndo}
              canRedo={canRedo}
              selectedWordId={workspace.selectedWordId}
              lowConfidenceThreshold={settings.lowConfidenceThreshold}
              onTextChange={(nextText) =>
                dispatch(editPageText({ pageNumber: currentPage.pageNumber, nextText }))
              }
              onUndo={() => dispatch(undoPageText(currentPage.pageNumber))}
              onRedo={() => dispatch(redoPageText(currentPage.pageNumber))}
              onSelectWord={(id) => dispatch(setSelectedWordId(id))}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
