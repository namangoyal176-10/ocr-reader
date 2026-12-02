import * as pdfjsLib from 'pdfjs-dist'

// Configure PDF.js worker via Vite-compatible module URL
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString()

export interface PdfPageInspection {
  pageNumber: number
  width: number
  height: number
  embeddedText: string
  isScanned: boolean
  imageDataUrl: string
}

export async function getPdfPageCount(file: File): Promise<number> {
  const buf = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise
  const count = pdf.numPages
  await (pdf as unknown as { destroy?: () => Promise<void> }).destroy?.()
  return count
}

export async function inspectAndRenderPdf(
  file: File,
  options: {
    selectedPages?: number[]
    maxPages?: number
    renderScale?: number
    signal?: AbortSignal
    onPageRendered?: (pageNumber: number, total: number) => void
  } = {},
): Promise<PdfPageInspection[]> {
  const { selectedPages, maxPages = 100, renderScale = 2.0, signal, onPageRendered } = options
  const buf = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise

  try {
    const totalInDoc = Math.min(pdf.numPages, maxPages)
    const targetPages =
      selectedPages && selectedPages.length > 0
        ? selectedPages.filter((p) => p >= 1 && p <= totalInDoc)
        : Array.from({ length: totalInDoc }, (_, i) => i + 1)

    const results: PdfPageInspection[] = []

    for (let idx = 0; idx < targetPages.length; idx++) {
      if (signal?.aborted) {
        throw new DOMException('PDF processing cancelled', 'AbortError')
      }

      const pageNum = targetPages[idx]
      const page = await pdf.getPage(pageNum)

      // 1. Extract embedded text layer
      const textContent = await page.getTextContent()
      const embeddedLines: string[] = []
      let currentLine = ''
      let lastY: number | null = null

      for (const item of textContent.items) {
        if (!('str' in item)) continue
        const y = Array.isArray(item.transform) ? item.transform[5] : null
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) embeddedLines.push(currentLine.trim())
          currentLine = item.str
        } else {
          currentLine += (currentLine && !currentLine.endsWith(' ') && !item.str.startsWith(' ') ? ' ' : '') + item.str
        }
        if (y !== null) lastY = y
      }
      if (currentLine.trim()) embeddedLines.push(currentLine.trim())
      const embeddedText = embeddedLines.join('\n').trim()

      // Heuristic: if embedded text has >= 25 alphanumeric characters, treat as digital PDF page
      const alphaNumCount = (embeddedText.match(/[a-zA-Z0-9\u0900-\u097F]/g) ?? []).length
      const isScanned = alphaNumCount < 25

      // 2. Render page to canvas for preview & OCR if scanned
      const viewport = page.getViewport({ scale: renderScale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas 2D context unavailable')

      await page.render({ canvas, canvasContext: ctx, viewport }).promise
      const imageDataUrl = canvas.toDataURL('image/png')

      results.push({
        pageNumber: pageNum,
        width: canvas.width,
        height: canvas.height,
        embeddedText,
        isScanned,
        imageDataUrl,
      })

      onPageRendered?.(idx + 1, targetPages.length)
      page.cleanup()
    }

    return results
  } finally {
    await (pdf as unknown as { destroy?: () => Promise<void> }).destroy?.()
  }
}
