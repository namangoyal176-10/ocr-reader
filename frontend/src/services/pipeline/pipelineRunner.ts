import { saveDocumentToHistory } from '@/db/dexie'
import { countWordsAndChars, sanitizeText } from '@/lib/utils'
import type { OcrDocument, OcrMode, PageResult } from '@/types/ocr'
import type { PipelineProgressEvent, PreprocessingConfig } from '@/types/pipeline'
import { analyzeConfidence } from './confidenceAnalyzer'
import { fileToDataUrl, validateDocumentFile } from './fileValidator'
import {
  detectDocumentType,
  extractInvoiceReceiptFields,
  extractTablesFromBlocks,
  reconstructReadingOrder,
} from './layoutAnalyzer'
import { runBackendOcr } from './paddleClient'
import { inspectAndRenderPdf } from './pdfProcessor'
import { preprocessImageDataUrl } from './preprocessor'
import { assessImageQuality, recommendPreprocessingFromQuality } from './qualityAssessor'
import { runTesseractOcr } from './tesseractWorker'

export interface RunPipelineOptions {
  file: File
  mode: OcrMode
  language: string
  preprocessing: PreprocessingConfig
  autoRecommendPreprocessing?: boolean
  selectedPages?: number[]
  maxFileSizeMb?: number
  maxPdfPages?: number
  lowConfidenceThreshold?: number
  backendUrl?: string
  serverConsentGranted?: boolean
  signal?: AbortSignal
  onProgress?: (event: PipelineProgressEvent) => void
  onPartialDocument?: (doc: OcrDocument) => void
}

export async function runOcrPipeline(options: RunPipelineOptions): Promise<OcrDocument> {
  const {
    file,
    mode,
    language,
    preprocessing,
    autoRecommendPreprocessing = false,
    selectedPages,
    maxFileSizeMb = 50,
    maxPdfPages = 100,
    lowConfidenceThreshold = 70,
    backendUrl = 'http://localhost:8000',
    serverConsentGranted = false,
    signal,
    onProgress,
    onPartialDocument,
  } = options

  const startedAt = performance.now()

  // Stage 1: File Validation
  onProgress?.({
    stage: 'validation',
    pageNumber: 0,
    totalPages: 1,
    progress: 5,
    message: 'Validating file signature and size...',
  })
  const validation = await validateDocumentFile(file, maxFileSizeMb)
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid file')
  }

  // Stage 2: Route to backend if Advanced / Handwriting mode with explicit consent
  if (mode === 'advanced' || mode === 'handwriting') {
    if (!serverConsentGranted) {
      throw new Error(
        'Explicit user consent is required before sending documents to the Python backend.',
      )
    }
    const backendDoc = await runBackendOcr(file, {
      baseUrl: backendUrl,
      language,
      mode,
      preprocessing,
      selectedPages,
      signal,
      onProgress: (progress, message) =>
        onProgress?.({
          stage: 'recognition',
          pageNumber: 1,
          totalPages: 1,
          progress,
          message,
        }),
    })
    await saveDocumentToHistory(backendDoc)
    return backendDoc
  }

  // Stage 3: Local Quick Scan (Browser-based PDF.js + OpenCV-style Canvas + Tesseract.js)
  const docId = crypto.randomUUID()
  const now = Date.now()
  const pages: PageResult[] = []

  if (validation.isPdf) {
    onProgress?.({
      stage: 'pdf_or_image_decode',
      pageNumber: 0,
      totalPages: 1,
      progress: 10,
      message: 'Inspecting PDF pages & embedded text...',
    })
    const pdfPages = await inspectAndRenderPdf(file, {
      selectedPages,
      maxPages: maxPdfPages,
      signal,
      onPageRendered: (done, total) =>
        onProgress?.({
          stage: 'pdf_or_image_decode',
          pageNumber: done,
          totalPages: total,
          progress: 10 + Math.round((done / total) * 20),
          message: `Rendered PDF page ${done} of ${total}`,
        }),
    })

    for (const pdfPage of pdfPages) {
      pages.push({
        pageNumber: pdfPage.pageNumber,
        width: pdfPage.width,
        height: pdfPage.height,
        imageDataUrl: pdfPage.imageDataUrl,
        sourceType: pdfPage.isScanned ? 'pdf_scanned' : 'pdf_text',
        status: pdfPage.isScanned ? 'idle' : 'completed',
        progress: pdfPage.isScanned ? 0 : 100,
        text: pdfPage.isScanned ? '' : sanitizeText(pdfPage.embeddedText),
        editedText: pdfPage.isScanned ? '' : sanitizeText(pdfPage.embeddedText),
        confidence: pdfPage.isScanned ? 0 : 100,
        lowConfidenceWordCount: 0,
        blocks: [],
        words: [],
        tables: [],
      })
    }
  } else {
    const dataUrl = await fileToDataUrl(file)
    pages.push({
      pageNumber: 1,
      width: validation.width ?? 0,
      height: validation.height ?? 0,
      imageDataUrl: dataUrl,
      sourceType: 'image',
      status: 'idle',
      progress: 0,
      text: '',
      editedText: '',
      confidence: 0,
      lowConfidenceWordCount: 0,
      blocks: [],
      words: [],
      tables: [],
    })
  }

  const baseDoc: OcrDocument = {
    id: docId,
    name: file.name,
    mimeType: validation.mimeType,
    fileSize: validation.fileSize,
    isPdf: validation.isPdf,
    pageCount: pages.length,
    language,
    mode,
    documentType: 'general',
    status: 'recognizing',
    createdAt: now,
    updatedAt: now,
    meanConfidence: 0,
    totalWords: 0,
    totalCharacters: 0,
    processingMs: 0,
    pages,
    thumbnailDataUrl: pages[0]?.imageDataUrl,
  }
  onPartialDocument?.(baseDoc)

  // Process each page that needs OCR
  for (let i = 0; i < pages.length; i++) {
    if (signal?.aborted) {
      throw new DOMException('Pipeline cancelled', 'AbortError')
    }

    const page = pages[i]
    if (page.sourceType === 'pdf_text') {
      continue
    }

    const pageStart = performance.now()
    page.status = 'assessing'
    onProgress?.({
      stage: 'quality_assessment',
      pageNumber: page.pageNumber,
      totalPages: pages.length,
      progress: Math.round(30 + (i / pages.length) * 60),
      message: `Assessing quality for page ${page.pageNumber}...`,
    })

    const quality = await assessImageQuality(page.imageDataUrl)
    page.quality = quality

    const effectiveConfig = autoRecommendPreprocessing
      ? recommendPreprocessingFromQuality(quality, preprocessing)
      : preprocessing

    page.status = 'preprocessing'
    onProgress?.({
      stage: 'preprocessing',
      pageNumber: page.pageNumber,
      totalPages: pages.length,
      progress: Math.round(35 + (i / pages.length) * 60),
      message: `Preprocessing page ${page.pageNumber}...`,
    })

    const processed = await preprocessImageDataUrl(page.imageDataUrl, effectiveConfig)
    page.preprocessedDataUrl = processed.dataUrl

    page.status = 'recognizing'
    const ocrOut = await runTesseractOcr(processed.dataUrl, language, {
      signal,
      onProgress: (p, msg) => {
        onProgress?.({
          stage: 'recognition',
          pageNumber: page.pageNumber,
          totalPages: pages.length,
          progress: Math.round(35 + ((i + p / 100) / pages.length) * 60),
          message: `Page ${page.pageNumber}: ${msg}`,
        })
      },
    })

    const orderedBlocks = reconstructReadingOrder(ocrOut.blocks, processed.width)
    const tables = extractTablesFromBlocks(orderedBlocks, page.pageNumber)
    const confSummary = analyzeConfidence(ocrOut.words, lowConfidenceThreshold)

    page.blocks = orderedBlocks
    page.words = ocrOut.words
    page.tables = tables
    page.text = ocrOut.text
    page.editedText = ocrOut.text
    page.confidence = ocrOut.confidence
    page.lowConfidenceWordCount = confSummary.lowConfidenceCount
    page.processingMs = Math.round(performance.now() - pageStart)
    page.progress = 100
    page.status = 'completed'

    onPartialDocument?.({ ...baseDoc, pages: [...pages] })
  }

  const fullText = pages.map((p) => p.editedText).join('\n\n')
  const { words, characters } = countWordsAndChars(fullText)
  const allTables = pages.flatMap((p) => p.tables)
  const confPages = pages.filter((p) => p.words.length > 0 || p.sourceType === 'pdf_text')
  const meanConfidence =
    confPages.length > 0
      ? Math.round(
          (confPages.reduce((acc, p) => acc + p.confidence, 0) / confPages.length) * 10,
        ) / 10
      : 0

  const finalDoc: OcrDocument = {
    ...baseDoc,
    status: 'completed',
    updatedAt: Date.now(),
    meanConfidence,
    totalWords: words,
    totalCharacters: characters,
    processingMs: Math.round(performance.now() - startedAt),
    documentType: detectDocumentType(fullText, allTables),
    extractedFields: extractInvoiceReceiptFields(fullText),
    pages,
  }

  await saveDocumentToHistory(finalDoc)
  onProgress?.({
    stage: 'completed',
    pageNumber: pages.length,
    totalPages: pages.length,
    progress: 100,
    message: 'Document processing complete',
  })

  return finalDoc
}
