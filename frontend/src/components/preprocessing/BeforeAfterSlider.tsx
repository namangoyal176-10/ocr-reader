import { GripVertical } from 'lucide-react'
import { useRef, useState } from 'react'

interface BeforeAfterSliderProps {
  beforeUrl: string
  afterUrl: string
  beforeLabel?: string
  afterLabel?: string
}

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeLabel = 'Original',
  afterLabel = 'Preprocessed',
}: BeforeAfterSliderProps) {
  const [position, setPosition] = useState(50)
  const containerRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const pct = ((clientX - rect.left) / rect.width) * 100
    setPosition(Math.max(0, Math.min(100, pct)))
  }

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        draggingRef.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        updateFromClientX(e.clientX)
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) updateFromClientX(e.clientX)
      }}
      onPointerUp={() => {
        draggingRef.current = false
      }}
      className="relative h-72 w-full select-none overflow-hidden rounded-xl border border-[var(--border-default)] bg-zinc-950/5 dark:bg-zinc-950"
      aria-label="Before and after preprocessing comparison slider"
    >
      {/* After image (full width) */}
      <img
        src={afterUrl}
        alt={afterLabel}
        className="h-full w-full object-contain pointer-events-none"
      />

      {/* Before image clipped */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      >
        <img
          src={beforeUrl}
          alt={beforeLabel}
          className="h-full w-full object-contain pointer-events-none"
        />
      </div>

      {/* Labels */}
      <span className="absolute top-2.5 left-2.5 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white">
        {beforeLabel}
      </span>
      <span className="absolute top-2.5 right-2.5 rounded-md bg-emerald-600/90 px-2 py-0.5 text-[11px] font-medium text-white">
        {afterLabel}
      </span>

      {/* Divider handle */}
      <div
        className="absolute inset-y-0 w-0.5 bg-emerald-500 shadow"
        style={{ left: `${position}%` }}
      >
        <div className="absolute top-1/2 -left-3.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-emerald-500 bg-[var(--bg-surface)] text-emerald-600 shadow-md">
          <GripVertical className="h-3.5 w-3.5" />
        </div>
      </div>
    </div>
  )
}
