export type OcrMode = 'quick' | 'advanced' | 'handwriting'

export type DocumentType =
  | 'general'
  | 'invoice'
  | 'receipt'
  | 'article'
  | 'table'
  | 'form'
  | 'letter'

export type BlockCategory =
  | 'heading'
  | 'paragraph'
  | 'table'
  | 'list'
  | 'key_value'
  | 'caption'
  | 'unknown'

export type ProcessingStatus =
  | 'idle'
  | 'validating'
  | 'assessing'
  | 'preprocessing'
  | 'recognizing'
  | 'completed'
  | 'cancelled'
  | 'error'

export interface BoundingBox {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface OcrWord {
  id: string
  text: string
  confidence: number // 0 - 100
  bbox: BoundingBox
  lineId: string
  isSuspicious?: boolean
  suggestion?: string
}

export interface OcrLine {
  id: string
  text: string
  confidence: number
  bbox: BoundingBox
  words: OcrWord[]
}

export interface OcrBlock {
  id: string
  category: BlockCategory
  readingOrder: number
  columnIndex: number
  text: string
  confidence: number
  bbox: BoundingBox
  lines: OcrLine[]
}

export interface ExtractedTable {
  id: string
  pageNumber: number
  bbox: BoundingBox
  headers: string[]
  rows: string[][]
}

export interface InvoiceReceiptFields {
  vendor?: string
  date?: string
  invoiceNumber?: string
  subtotal?: string
  tax?: string
  total?: string
  currency?: string
  lineItems?: Array<{ description: string; quantity?: string; amount?: string }>
}

export interface ImageQualityMetrics {
  blurScore: number // Laplacian variance; higher is sharper
  contrastScore: number // 0 - 100
  brightnessScore: number // 0 - 255
  estimatedSkewDeg: number
  isLowResolution: boolean
  isBlurry: boolean
  isLowContrast: boolean
  recommendations: string[]
}

export interface PageResult {
  pageNumber: number
  width: number
  height: number
  imageDataUrl: string // Original or rendered page image
  preprocessedDataUrl?: string
  sourceType: 'image' | 'pdf_text' | 'pdf_scanned'
  status: ProcessingStatus
  progress: number // 0 - 100
  text: string
  editedText: string
  confidence: number // 0 - 100 actual engine mean confidence
  lowConfidenceWordCount: number
  blocks: OcrBlock[]
  words: OcrWord[]
  tables: ExtractedTable[]
  quality?: ImageQualityMetrics
  orientationDeg?: number
  processingMs?: number
  error?: string
}

export interface OcrDocument {
  id: string
  name: string
  mimeType: string
  fileSize: number
  isPdf: boolean
  pageCount: number
  language: string
  detectedLanguage?: string
  mode: OcrMode
  documentType: DocumentType
  status: ProcessingStatus
  createdAt: number
  updatedAt: number
  meanConfidence: number
  totalWords: number
  totalCharacters: number
  processingMs: number
  pages: PageResult[]
  extractedFields?: InvoiceReceiptFields
  thumbnailDataUrl?: string
}
