import { Camera, ClipboardPaste, FileWarning, Upload, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Badge } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { cn, formatBytes } from '@/lib/utils'
import { validateDocumentFile, type FileValidationResult } from '@/services/pipeline/fileValidator'
import { getPdfPageCount } from '@/services/pipeline/pdfProcessor'

export interface QueuedFileItem {
  id: string
  file: File
  validation: FileValidationResult
  pageCount: number
  previewUrl?: string
}

interface DropZoneProps {
  multiple?: boolean
  maxSizeMb?: number
  onFilesAccepted: (items: QueuedFileItem[]) => void
  compact?: boolean
}

export function DropZone({
  multiple = true,
  maxSizeMb = 50,
  onFilesAccepted,
  compact = false,
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [isDragging, setIsDragging] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)

  const processFiles = useCallback(
    async (fileList: File[]) => {
      if (fileList.length === 0) return
      const accepted: QueuedFileItem[] = []
      const newErrors: string[] = []

      for (const file of multiple ? fileList : [fileList[0]]) {
        const validation = await validateDocumentFile(file, maxSizeMb)
        if (!validation.valid) {
          newErrors.push(`${file.name}: ${validation.error}`)
          continue
        }
        let pageCount = 1
        let previewUrl: string | undefined
        if (validation.isPdf) {
          try {
            pageCount = await getPdfPageCount(file)
          } catch {
            newErrors.push(`${file.name}: Failed to parse PDF structure.`)
            continue
          }
        } else {
          previewUrl = URL.createObjectURL(file)
        }
        accepted.push({
          id: crypto.randomUUID(),
          file,
          validation,
          pageCount,
          previewUrl,
        })
      }

      setErrors(newErrors)
      if (accepted.length > 0) {
        onFilesAccepted(accepted)
      }
    },
    [maxSizeMb, multiple, onFilesAccepted],
  )

  // Clipboard paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      const pastedFiles: File[] = []
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile()
          if (blob) {
            const ext = item.type.split('/')[1] || 'png'
            pastedFiles.push(
              new File([blob], `clipboard-${Date.now()}.${ext}`, { type: item.type }),
            )
          }
        }
      }
      if (pastedFiles.length > 0) {
        void processFiles(pastedFiles)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [processFiles])

  const openCamera = async () => {
    setCameraError(null)
    setCameraOpen(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
    } catch {
      setCameraError('Camera access was denied or no camera device is available.')
    }
  }

  const closeCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setCameraOpen(false)
  }

  const captureFrame = () => {
    const video = videoRef.current
    if (!video || video.videoWidth === 0) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(video, 0, 0)
    canvas.toBlob((blob) => {
      if (blob) {
        const file = new File([blob], `camera-${Date.now()}.png`, { type: 'image/png' })
        void processFiles([file])
      }
      closeCamera()
    }, 'image/png')
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setIsDragging(false)
          void processFiles(Array.from(e.dataTransfer.files))
        }}
        className={cn(
          'relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed transition-colors',
          compact ? 'p-6' : 'p-10',
          isDragging
            ? 'border-emerald-500 bg-emerald-500/5'
            : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-emerald-500/60',
        )}
      >
        <input
          ref={inputRef}
          type="file"
          aria-label="Upload document files"
          multiple={multiple}
          accept=".jpg,.jpeg,.png,.webp,.tif,.tiff,.bmp,.pdf,image/*,application/pdf"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void processFiles(Array.from(e.target.files))
            e.target.value = ''
          }}
        />

        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-emerald-600 dark:text-emerald-400">
          <Upload className="h-5 w-5" />
        </div>
        <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
          Drop images or PDFs here, or{' '}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="text-emerald-600 underline-offset-4 hover:underline dark:text-emerald-400"
          >
            browse files
          </button>
        </p>
        <p className="mt-1 text-center text-xs text-[var(--text-secondary)]">
          Supports JPG, PNG, WEBP, TIFF, BMP, and scanned or digital PDFs (up to {maxSizeMb} MB).
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => inputRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" />
            Select Files
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={openCamera}>
            <Camera className="h-3.5 w-3.5" />
            Camera Capture
          </Button>
          <Badge variant="neutral">
            <ClipboardPaste className="h-3 w-3" />
            Ctrl/Cmd+V Paste Supported
          </Badge>
        </div>
      </div>

      {errors.length > 0 && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
        >
          <div className="flex items-start gap-2">
            <FileWarning className="mt-0.5 h-4 w-4 shrink-0" />
            <ul className="space-y-0.5">
              {errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
          <button type="button" onClick={() => setErrors([])} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <Dialog
        open={cameraOpen}
        onClose={closeCamera}
        title="Camera Document Capture"
        description="Position your document clearly within the frame and capture."
      >
        {cameraError ? (
          <p className="text-xs text-red-600 dark:text-red-400">{cameraError}</p>
        ) : (
          <div className="space-y-3">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full rounded-lg border border-[var(--border-default)] bg-black"
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={closeCamera}>
                Cancel
              </Button>
              <Button size="sm" onClick={captureFrame}>
                <Camera className="h-3.5 w-3.5" />
                Capture Document
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}

export function FileMetadataRow({
  item,
  onRemove,
}: {
  item: QueuedFileItem
  onRemove?: (id: string) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium text-[var(--text-primary)]">{item.file.name}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[var(--text-muted)]">
          <span>{formatBytes(item.validation.fileSize)}</span>
          {item.validation.width && item.validation.height && (
            <span>
              {item.validation.width} × {item.validation.height} px
            </span>
          )}
          <span>
            {item.pageCount} {item.pageCount === 1 ? 'page' : 'pages'}
          </span>
          <span className="uppercase">{item.validation.detectedFormat}</span>
        </div>
      </div>
      {onRemove && (
        <button
          type="button"
          onClick={() => onRemove(item.id)}
          aria-label={`Remove ${item.file.name}`}
          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}
