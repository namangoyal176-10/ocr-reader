import type {
  BlockCategory,
  DocumentType,
  ExtractedTable,
  InvoiceReceiptFields,
  OcrBlock,
  OcrLine,
} from '@/types/ocr'

export function reconstructReadingOrder(blocks: OcrBlock[], pageWidth: number): OcrBlock[] {
  if (blocks.length <= 1) return blocks

  // Assign column index based on horizontal center when blocks don't span full page
  const halfPage = pageWidth * 0.5
  const ordered = blocks.map((b) => {
    const width = b.bbox.x1 - b.bbox.x0
    const center = (b.bbox.x0 + b.bbox.x1) / 2
    const isFullWidth = width > pageWidth * 0.65
    const columnIndex = isFullWidth ? 0 : center < halfPage ? 0 : 1
    return { ...b, columnIndex }
  })

  // Sort by columnIndex if multi-column is detected, otherwise top-to-bottom
  const hasMultipleCols =
    ordered.some((b) => b.columnIndex === 1) && ordered.some((b) => b.columnIndex === 0)

  ordered.sort((a, b) => {
    if (hasMultipleCols && a.columnIndex !== b.columnIndex) {
      // Keep full-width headers at top before column split
      const aFull = a.bbox.x1 - a.bbox.x0 > pageWidth * 0.65
      const bFull = b.bbox.x1 - b.bbox.x0 > pageWidth * 0.65
      if (aFull || bFull) return a.bbox.y0 - b.bbox.y0
      return a.columnIndex - b.columnIndex
    }
    return a.bbox.y0 - b.bbox.y0
  })

  return ordered.map((b, idx) => ({
    ...b,
    readingOrder: idx,
    category: classifyBlock(b),
  }))
}

export function classifyBlock(block: OcrBlock): BlockCategory {
  const text = block.text.trim()
  if (!text) return 'unknown'
  const lines = text.split('\n').filter(Boolean)

  if (lines.length === 1 && text.length < 70 && !text.endsWith('.')) {
    const words = text.split(/\s+/)
    if (words.length <= 8) return 'heading'
  }
  if (lines.every((l) => /^([•\-*]|\d+[.)])\s+/.test(l.trim()))) {
    return 'list'
  }
  if (lines.length >= 2 && lines.filter((l) => /:\s+\S+/.test(l)).length >= 2) {
    return 'key_value'
  }
  if (block.lines.some((l) => l.words.length >= 3 && hasColumnarSpacing(l))) {
    return 'table'
  }
  return 'paragraph'
}

function hasColumnarSpacing(line: OcrLine): boolean {
  if (line.words.length < 3) return false
  let largeGaps = 0
  for (let i = 1; i < line.words.length; i++) {
    const gap = line.words[i].bbox.x0 - line.words[i - 1].bbox.x1
    if (gap > 35) largeGaps++
  }
  return largeGaps >= 2
}

export function extractTablesFromBlocks(blocks: OcrBlock[], pageNumber: number): ExtractedTable[] {
  const tables: ExtractedTable[] = []
  const candidateLines: OcrLine[] = []

  for (const b of blocks) {
    for (const l of b.lines) {
      if (hasColumnarSpacing(l)) {
        candidateLines.push(l)
      }
    }
  }

  if (candidateLines.length < 2) return tables

  const rows: string[][] = candidateLines.map((line) => {
    const cells: string[] = []
    let current = line.words[0]?.text ?? ''
    for (let i = 1; i < line.words.length; i++) {
      const gap = line.words[i].bbox.x0 - line.words[i - 1].bbox.x1
      if (gap > 35) {
        cells.push(current.trim())
        current = line.words[i].text
      } else {
        current += ' ' + line.words[i].text
      }
    }
    if (current.trim()) cells.push(current.trim())
    return cells
  })

  const maxCols = Math.max(...rows.map((r) => r.length))
  const normalized = rows.map((r) => {
    const copy = [...r]
    while (copy.length < maxCols) copy.push('')
    return copy
  })

  const first = candidateLines[0].bbox
  const last = candidateLines[candidateLines.length - 1].bbox

  tables.push({
    id: `tbl-p${pageNumber}-1`,
    pageNumber,
    bbox: {
      x0: Math.min(...candidateLines.map((l) => l.bbox.x0)),
      y0: first.y0,
      x1: Math.max(...candidateLines.map((l) => l.bbox.x1)),
      y1: last.y1,
    },
    headers: normalized[0] ?? [],
    rows: normalized.slice(1),
  })

  return tables
}

export function detectDocumentType(fullText: string, tables: ExtractedTable[]): DocumentType {
  const lower = fullText.toLowerCase()
  if (/(invoice|bill to|invoice\s*#|gst|vat|subtotal|amount due)/i.test(lower)) {
    return 'invoice'
  }
  if (/(receipt|thank you for shopping|cashier|change due|total\s*[:$₹€£])/i.test(lower)) {
    return 'receipt'
  }
  if (tables.length > 0 && fullText.split('\n').length < 40) {
    return 'table'
  }
  if (/(dear\s+[a-z]+,|sincerely,|regards,)/i.test(lower)) {
    return 'letter'
  }
  if (/(name:|date of birth|signature:|address:)/i.test(lower)) {
    return 'form'
  }
  if (fullText.length > 600) {
    return 'article'
  }
  return 'general'
}

export function extractInvoiceReceiptFields(fullText: string): InvoiceReceiptFields | undefined {
  const lines = fullText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) return undefined

  const currencyMatch = fullText.match(/(\$|₹|€|£|USD|INR|EUR|GBP)/)
  const dateMatch = fullText.match(
    /\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}[/-]\d{1,2}[/-]\d{1,2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/i,
  )
  const invMatch = fullText.match(/(?:invoice|inv|receipt|bill)\s*(?:#|no\.?|number)?\s*[:#-]?\s*([A-Z0-9-]{3,20})/i)
  const totalMatch = fullText.match(/\b(?:grand\s*total|total\s*due|total\s*amount|total)\b\s*[:\-]?\s*([₹$€£]?\s*\d[\d,]*\.?\d*)/i)
  const taxMatch = fullText.match(/(?:tax|gst|vat)\s*(?:\(\d+%\))?\s*[:\-]?\s*([₹$€£]?\s*\d[\d,]*\.?\d*)/i)
  const subtotalMatch = fullText.match(/(?:subtotal|sub-total)\s*[:\-]?\s*([₹$€£]?\s*\d[\d,]*\.?\d*)/i)

  const fields: InvoiceReceiptFields = {
    vendor: lines[0]?.slice(0, 60),
    date: dateMatch?.[1],
    invoiceNumber: invMatch?.[1],
    subtotal: subtotalMatch?.[1]?.trim(),
    tax: taxMatch?.[1]?.trim(),
    total: totalMatch?.[1]?.trim(),
    currency: currencyMatch?.[1],
  }

  const hasAny = Boolean(fields.date || fields.invoiceNumber || fields.total || fields.tax)
  return hasAny ? fields : undefined
}
