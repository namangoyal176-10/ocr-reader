import { useLiveQuery } from 'dexie-react-hooks'
import { ExternalLink, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Card'
import {
  clearAllHistory,
  deleteDocumentFromHistory,
  searchHistoryDocuments,
} from '@/db/dexie'
import { formatBytes, formatDuration } from '@/lib/utils'
import { useAppDispatch } from '@/store/hooks'
import { setActiveDocument } from '@/store/slices/workspaceSlice'

export function HistoryPage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const [query, setQuery] = useState('')

  const docs = useLiveQuery(() => searchHistoryDocuments(query), [query]) ?? []

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Document History</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Search across all locally stored documents and extracted text in IndexedDB.
          </p>
        </div>
        {docs.length > 0 && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              if (window.confirm('Clear all locally stored OCR history?')) {
                void clearAllHistory()
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear All History
          </Button>
        )}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--text-muted)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search document names, types, or extracted text..."
          className="h-9 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] pr-3 pl-9 text-xs outline-none focus:border-emerald-500"
        />
      </div>

      {docs.length === 0 ? (
        <Card className="p-10 text-center text-xs text-[var(--text-muted)]">
          {query ? 'No documents match your search query.' : 'No document history yet.'}
        </Card>
      ) : (
        <div className="space-y-2.5">
          {docs.map((doc) => (
            <Card key={doc.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-medium">{doc.name}</span>
                  <Badge variant="emerald" className="uppercase">
                    {doc.mode}
                  </Badge>
                  <Badge variant="neutral" className="capitalize">
                    {doc.documentType}
                  </Badge>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                  <span>{new Date(doc.updatedAt).toLocaleString()}</span>
                  <span>{doc.totalWords} words</span>
                  <span>{doc.meanConfidence}% confidence</span>
                  <span>{formatBytes(doc.fileSize)}</span>
                  <span>{formatDuration(doc.processingMs)}</span>
                </div>
                {doc.searchableText && (
                  <p className="mt-2 line-clamp-2 text-xs text-[var(--text-secondary)]">
                    {doc.pages[0]?.editedText?.slice(0, 220)}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    dispatch(setActiveDocument(doc))
                    navigate('/workspace')
                  }}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${doc.name}`}
                  onClick={() => void deleteDocumentFromHistory(doc.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
