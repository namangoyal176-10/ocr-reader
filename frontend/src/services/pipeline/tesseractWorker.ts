import { createWorker, type Worker } from 'tesseract.js'
import type { OcrBlock, OcrLine, OcrWord } from '@/types/ocr'
import { sanitizeText } from '@/lib/utils'

export const SUPPORTED_TESSERACT_LANGUAGES = [
  { code: 'eng', label: 'English' },
  { code: 'hin', label: 'Hindi (हिन्दी)' },
  { code: 'eng+hin', label: 'English + Hindi' },
  { code: 'spa', label: 'Spanish' },
  { code: 'fra', label: 'French' },
  { code: 'deu', label: 'German' },
  { code: 'ita', label: 'Italian' },
  { code: 'por', label: 'Portuguese' },
  { code: 'ara', label: 'Arabic' },
  { code: 'jpn', label: 'Japanese' },
  { code: 'chi_sim', label: 'Chinese (Simplified)' },
] as const

export interface TesseractOcrOutput {
  text: string
  confidence: number
  blocks: OcrBlock[]
  words: OcrWord[]
  processingMs: number
}

let cachedWorker: Worker | null = null
let cachedLanguage: string | null = null

export async function terminateTesseractWorker(): Promise<void> {
  if (cachedWorker) {
    await cachedWorker.terminate()
    cachedWorker = null
    cachedLanguage = null
  }
}

export async function runTesseractOcr(
  imageSource: string | HTMLCanvasElement | Blob,
  language: string,
  options: {
    onProgress?: (progress: number, status: string) => void
    signal?: AbortSignal
  } = {},
): Promise<TesseractOcrOutput> {
  const start = performance.now()
  const { onProgress, signal } = options

  if (signal?.aborted) {
    throw new DOMException('OCR cancelled', 'AbortError')
  }

  const normalizedLang = language === 'auto' ? 'eng' : language

  if (!cachedWorker || cachedLanguage !== normalizedLang) {
    await terminateTesseractWorker()
    onProgress?.(5, `Loading ${normalizedLang} OCR model...`)
    cachedWorker = await createWorker(normalizedLang, 1, {
      logger: (m) => {
        if (m.status === 'recognizing text' && typeof m.progress === 'number') {
          onProgress?.(Math.round(15 + m.progress * 80), 'Recognizing text...')
        } else if (typeof m.progress === 'number') {
          onProgress?.(Math.round(m.progress * 15), m.status)
        }
      },
    })
    cachedLanguage = normalizedLang
  }

  if (signal?.aborted) {
    await terminateTesseractWorker()
    throw new DOMException('OCR cancelled', 'AbortError')
  }

  const result = await cachedWorker.recognize(
    imageSource,
    {},
    { blocks: true, text: true, hocr: false, tsv: false },
  )

  if (signal?.aborted) {
    throw new DOMException('OCR cancelled', 'AbortError')
  }

  const blocks: OcrBlock[] = []
  const allWords: OcrWord[] = []

  const rawBlocks = result.data.blocks ?? []
  rawBlocks.forEach((b, bIdx) => {
    const blockId = `blk-${bIdx}`
    const lines: OcrLine[] = []

    b.paragraphs.forEach((p, pIdx) => {
      p.lines.forEach((l, lIdx) => {
        const lineId = `${blockId}-p${pIdx}-l${lIdx}`
        const words: OcrWord[] = l.words
          .filter((w) => w.text.trim().length > 0)
          .map((w, wIdx) => {
            const wordObj: OcrWord = {
              id: `${lineId}-w${wIdx}`,
              text: sanitizeText(w.text),
              confidence: Math.round(w.confidence * 10) / 10,
              bbox: {
                x0: w.bbox.x0,
                y0: w.bbox.y0,
                x1: w.bbox.x1,
                y1: w.bbox.y1,
              },
              lineId,
            }
            allWords.push(wordObj)
            return wordObj
          })

        if (words.length > 0) {
          lines.push({
            id: lineId,
            text: sanitizeText(l.text.trim()),
            confidence: Math.round(l.confidence * 10) / 10,
            bbox: {
              x0: l.bbox.x0,
              y0: l.bbox.y0,
              x1: l.bbox.x1,
              y1: l.bbox.y1,
            },
            words,
          })
        }
      })
    })

    if (lines.length > 0) {
      blocks.push({
        id: blockId,
        category: 'paragraph',
        readingOrder: bIdx,
        columnIndex: 0,
        text: sanitizeText(b.text.trim()),
        confidence: Math.round(b.confidence * 10) / 10,
        bbox: {
          x0: b.bbox.x0,
          y0: b.bbox.y0,
          x1: b.bbox.x1,
          y1: b.bbox.y1,
        },
        lines,
      })
    }
  })

  const rawConf = typeof result.data.confidence === 'number' ? result.data.confidence : 0
  const meanWordConf =
    allWords.length > 0
      ? allWords.reduce((acc, w) => acc + w.confidence, 0) / allWords.length
      : rawConf

  const finalConfidence = Math.round((rawConf > 0 ? rawConf : meanWordConf) * 10) / 10

  onProgress?.(100, 'Completed')

  return {
    text: sanitizeText(result.data.text.trim()),
    confidence: finalConfidence,
    blocks,
    words: allWords,
    processingMs: Math.round(performance.now() - start),
  }
}
