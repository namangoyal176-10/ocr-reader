import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Redo2,
  Replace,
  Search,
  Undo2,
  Wand2,
} from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { cn, countWordsAndChars, getConfidenceBg } from '@/lib/utils'
import { exportDocument, type ExportFormat, type ExportScope } from '@/services/export'
import type { OcrDocument, PageResult } from '@/types/ocr'

interface TextEditorPanelProps {
  document: OcrDocument
  page: PageResult
  canUndo: boolean
  canRedo: boolean
  selectedWordId: string | null
  lowConfidenceThreshold: number
  onTextChange: (nextText: string) => void
  onUndo: () => void
  onRedo: () => void
  onSelectWord: (wordId: string | null) => void
}

const EXPORT_FORMATS: Array<{ format: ExportFormat; label: string }> = [
  { format: 'txt', label: 'Plain Text (.txt)' },
  { format: 'md', label: 'Markdown (.md)' },
  { format: 'docx', label: 'Word Document (.docx)' },
  { format: 'pdf', label: 'Searchable PDF (.pdf)' },
  { format: 'json', label: 'Structured JSON (.json)' },
  { format: 'csv', label: 'Table Data (.csv)' },
  { format: 'html', label: 'Web Page (.html)' },
]

export function TextEditorPanel({
  document,
  page,
  canUndo,
  canRedo,
  selectedWordId,
  lowConfidenceThreshold,
  onTextChange,
  onUndo,
  onRedo,
  onSelectWord,
}: TextEditorPanelProps) {
  const [copied, setCopied] = useState(false)
  const [showFind, setShowFind] = useState(false)
  const [findText, setFindText] = useState('')
  const [replaceText, setReplaceText] = useState('')
  const [exportScope, setExportScope] = useState<ExportScope>('document')
  const [exportOpen, setExportOpen] = useState(false)

  const { words, characters } = countWordsAndChars(page.editedText)
  const lowWords = page.words.filter((w) => w.confidence < lowConfidenceThreshold)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(page.editedText)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const handleReplaceAll = () => {
    if (!findText) return
    onTextChange(page.editedText.split(findText).join(replaceText))
  }

  const applyFormatting = (kind: 'trim' | 'unwrap' | 'upper' | 'lower') => {
    let next = page.editedText
    if (kind === 'trim') {
      next = next
        .split('\n')
        .map((l) => l.replace(/\s+/g, ' ').trim())
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
    } else if (kind === 'unwrap') {
      next = next.replace(/([^\n])\n([^\n])/g, '$1 $2')
    } else if (kind === 'upper') {
      next = next.toUpperCase()
    } else if (kind === 'lower') {
      next = next.toLowerCase()
    }
    onTextChange(next)
  }

  const handleWordClickFromEditor = () => {
    const textarea = window.document.getElementById('ocr-text-editor') as HTMLTextAreaElement | null
    if (!textarea || page.words.length === 0) return
    const pos = textarea.selectionStart
    const text = page.editedText
    const before = text.slice(0, pos).split(/\s+/).pop() ?? ''
    const after = text.slice(pos).split(/\s+/)[0] ?? ''
    const clickedToken = (before + after).trim().toLowerCase()
    if (!clickedToken) return
    const match = page.words.find((w) => w.text.toLowerCase() === clickedToken)
    if (match) onSelectWord(match.id)
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] px-3 py-2">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="Undo"
          >
            <Undo2 className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="Redo"
          >
            <Redo2 className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant={showFind ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setShowFind(!showFind)}
          >
            <Search className="h-3.5 w-3.5" />
            Find
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => applyFormatting('unwrap')}>
            <Wand2 className="h-3.5 w-3.5" />
            Unwrap
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => applyFormatting('trim')}>
            Clean
          </Button>
        </div>

        <div className="relative flex items-center gap-1.5">
          <Button type="button" variant="secondary" size="sm" onClick={handleCopy}>
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => setExportOpen(!exportOpen)}
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </Button>

          {exportOpen && (
            <div className="absolute top-10 right-0 z-30 w-56 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-2 shadow-xl">
              <div className="mb-2 flex rounded-lg bg-[var(--bg-subtle)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setExportScope('document')}
                  className={cn(
                    'flex-1 rounded-md py-1 font-medium',
                    exportScope === 'document' && 'bg-[var(--bg-surface)] shadow-xs',
                  )}
                >
                  All Pages
                </button>
                <button
                  type="button"
                  onClick={() => setExportScope('page')}
                  className={cn(
                    'flex-1 rounded-md py-1 font-medium',
                    exportScope === 'page' && 'bg-[var(--bg-surface)] shadow-xs',
                  )}
                >
                  Page {page.pageNumber}
                </button>
              </div>
              <div className="space-y-0.5">
                {EXPORT_FORMATS.map((item) => (
                  <button
                    key={item.format}
                    type="button"
                    onClick={async () => {
                      setExportOpen(false)
                      await exportDocument(document, item.format, exportScope, page.pageNumber)
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Find & Replace Bar */}
      {showFind && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-xs">
          <input
            type="text"
            value={findText}
            onChange={(e) => setFindText(e.target.value)}
            placeholder="Find..."
            className="h-7 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 text-xs outline-none focus:border-emerald-500"
          />
          <input
            type="text"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace with..."
            className="h-7 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 text-xs outline-none focus:border-emerald-500"
          />
          <Button type="button" size="sm" variant="secondary" onClick={handleReplaceAll}>
            <Replace className="h-3 w-3" />
            Replace All
          </Button>
        </div>
      )}

      {/* Main Editable Textarea */}
      <textarea
        id="ocr-text-editor"
        value={page.editedText}
        onChange={(e) => onTextChange(e.target.value)}
        onClick={handleWordClickFromEditor}
        aria-label="Extracted editable OCR text"
        placeholder="Extracted text will appear here..."
        className="flex-1 resize-none bg-transparent p-4 font-sans text-sm leading-relaxed text-[var(--text-primary)] outline-none"
      />

      {/* Low-Confidence Word Inspector */}
      {lowWords.length > 0 && (
        <div className="border-t border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
            Low-Confidence Tokens ({lowWords.length} below {lowConfidenceThreshold}%) — click to
            locate on document
          </div>
          <div className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
            {lowWords.slice(0, 40).map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onSelectWord(w.id)}
                className={cn(
                  'rounded border px-1.5 py-0.5 font-mono text-[11px] transition-all',
                  getConfidenceBg(w.confidence),
                  selectedWordId === w.id && 'ring-2 ring-emerald-500',
                )}
              >
                {w.text} <span className="opacity-70">{Math.round(w.confidence)}%</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Footer Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] px-3 py-1.5 text-[11px] text-[var(--text-muted)]">
        <div className="flex items-center gap-3">
          <span>{words} words</span>
          <span>{characters} chars</span>
          <span>Source: {page.sourceType === 'pdf_text' ? 'Embedded PDF Text' : 'OCR'}</span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={page.confidence >= 85 ? 'emerald' : page.confidence >= 65 ? 'amber' : 'red'}>
            Confidence: {page.confidence.toFixed(1)}%
          </Badge>
        </div>
      </div>
    </div>
  )
}
