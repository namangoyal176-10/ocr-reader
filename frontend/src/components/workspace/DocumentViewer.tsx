import { Eye, Layers, RotateCw, ZoomIn, ZoomOut } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import type { OverlayMode } from '@/store/slices/workspaceSlice'
import type { PageResult } from '@/types/ocr'

interface DocumentViewerProps {
  page: PageResult
  zoom: number
  rotationDeg: number
  overlayMode: OverlayMode
  selectedWordId: string | null
  hoveredWordId: string | null
  showPreprocessed: boolean
  onZoomChange: (z: number) => void
  onRotate: (deg: number) => void
  onOverlayModeChange: (mode: OverlayMode) => void
  onTogglePreprocessed: () => void
  onSelectWord: (wordId: string | null) => void
}

export function DocumentViewer({
  page,
  zoom,
  rotationDeg,
  overlayMode,
  selectedWordId,
  hoveredWordId,
  showPreprocessed,
  onZoomChange,
  onRotate,
  onOverlayModeChange,
  onTogglePreprocessed,
  onSelectWord,
}: DocumentViewerProps) {
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  )

  const imgSrc =
    showPreprocessed && page.preprocessedDataUrl ? page.preprocessedDataUrl : page.imageDataUrl

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] px-3 py-2">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onZoomChange(zoom - 0.2)}
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="w-12 text-center font-mono text-xs text-[var(--text-secondary)]">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onZoomChange(zoom + 0.2)}
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onZoomChange(1)
              setPan({ x: 0, y: 0 })
            }}
          >
            Reset
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onRotate(rotationDeg + 90)}
            aria-label="Rotate 90 degrees"
          >
            <RotateCw className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          {page.preprocessedDataUrl && (
            <Button
              type="button"
              variant={showPreprocessed ? 'default' : 'secondary'}
              size="sm"
              onClick={onTogglePreprocessed}
            >
              <Eye className="h-3.5 w-3.5" />
              {showPreprocessed ? 'Preprocessed' : 'Original'}
            </Button>
          )}
          <div className="flex items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5 text-xs">
            <Layers className="mx-1.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            {(['none', 'boxes', 'confidence', 'heatmap'] as OverlayMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onOverlayModeChange(m)}
                className={cn(
                  'rounded-md px-2 py-1 capitalize transition-colors',
                  overlayMode === m
                    ? 'bg-[var(--bg-surface)] font-medium text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        className="relative flex-1 overflow-auto bg-zinc-100/80 p-4 dark:bg-zinc-950/60"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).dataset.wordBox) return
          draggingRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: pan.x,
            origY: pan.y,
          }
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return
          setPan({
            x: draggingRef.current.origX + (e.clientX - draggingRef.current.startX),
            y: draggingRef.current.origY + (e.clientY - draggingRef.current.startY),
          })
        }}
        onPointerUp={() => {
          draggingRef.current = null
        }}
      >
        <div
          className="relative mx-auto w-fit origin-center transition-transform duration-75"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotationDeg}deg)`,
          }}
        >
          <img
            src={imgSrc}
            alt={`Page ${page.pageNumber}`}
            className="block max-w-full rounded shadow-sm select-none"
            style={{ maxHeight: '72vh' }}
            draggable={false}
          />

          {/* Interactive SVG Overlay mapped to natural pixel dimensions */}
          {overlayMode !== 'none' && page.width > 0 && page.height > 0 && page.words.length > 0 && (
            <svg
              viewBox={`0 0 ${page.width} ${page.height}`}
              className="absolute inset-0 h-full w-full"
              preserveAspectRatio="none"
            >
              {page.words.map((w) => {
                const isSelected = w.id === selectedWordId || w.id === hoveredWordId
                const conf = w.confidence
                let stroke = 'rgba(16, 185, 129, 0.55)'
                let fill = 'transparent'

                if (overlayMode === 'confidence') {
                  stroke =
                    conf >= 85
                      ? 'rgba(16, 185, 129, 0.8)'
                      : conf >= 65
                        ? 'rgba(245, 158, 11, 0.85)'
                        : 'rgba(239, 68, 68, 0.9)'
                } else if (overlayMode === 'heatmap') {
                  stroke = 'transparent'
                  fill =
                    conf >= 85
                      ? 'rgba(16, 185, 129, 0.20)'
                      : conf >= 65
                        ? 'rgba(245, 158, 11, 0.28)'
                        : 'rgba(239, 68, 68, 0.38)'
                }

                if (isSelected) {
                  stroke = '#10b981'
                  fill = 'rgba(16, 185, 129, 0.28)'
                }

                return (
                  <rect
                    key={w.id}
                    data-word-box="true"
                    x={w.bbox.x0}
                    y={w.bbox.y0}
                    width={Math.max(1, w.bbox.x1 - w.bbox.x0)}
                    height={Math.max(1, w.bbox.y1 - w.bbox.y0)}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSelected ? 3 : 1.5}
                    className="cursor-pointer transition-opacity hover:opacity-90"
                    onClick={() => onSelectWord(w.id === selectedWordId ? null : w.id)}
                  >
                    <title>{`${w.text} (${w.confidence.toFixed(1)}%)`}</title>
                  </rect>
                )
              })}
            </svg>
          )}
        </div>
      </div>
    </div>
  )
}
