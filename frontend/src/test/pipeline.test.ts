import { describe, expect, it } from 'vitest'
import { exportAsCsv, exportAsJson, exportAsMarkdown } from '@/services/export'
import { analyzeConfidence } from '@/services/pipeline/confidenceAnalyzer'
import { validateDocumentFile } from '@/services/pipeline/fileValidator'
import {
  detectDocumentType,
  extractInvoiceReceiptFields,
  reconstructReadingOrder,
} from '@/services/pipeline/layoutAnalyzer'
import type { OcrBlock, OcrDocument, OcrWord } from '@/types/ocr'

describe('File Validator', () => {
  it('rejects empty files', async () => {
    const f = new File([], 'empty.png', { type: 'image/png' })
    const res = await validateDocumentFile(f)
    expect(res.valid).toBe(false)
    expect(res.error).toMatch(/empty/i)
  })

  it('rejects files with spoofed magic bytes', async () => {
    const f = new File(['not-a-real-png'], 'fake.png', { type: 'image/png' })
    const res = await validateDocumentFile(f)
    expect(res.valid).toBe(false)
    expect(res.error).toMatch(/signature/i)
  })
})

describe('Layout & Confidence Analyzers', () => {
  it('detects invoice type and extracts key fields', () => {
    const text = 'Acme Corp\nInvoice #INV-204\nDate: 12/02/2026\nSubtotal: $100.00\nTax: $10.00\nTotal: $110.00'
    expect(detectDocumentType(text, [])).toBe('invoice')
    const fields = extractInvoiceReceiptFields(text)
    expect(fields?.invoiceNumber).toBe('INV-204')
    expect(fields?.total).toBe('$110.00')
  })

  it('orders multi-column blocks left-column first then right-column', () => {
    const blocks: OcrBlock[] = [
      {
        id: 'b2',
        category: 'paragraph',
        readingOrder: 0,
        columnIndex: 1,
        text: 'Right column top',
        confidence: 95,
        bbox: { x0: 520, y0: 40, x1: 880, y1: 90 },
        lines: [],
      },
      {
        id: 'b1',
        category: 'paragraph',
        readingOrder: 1,
        columnIndex: 0,
        text: 'Left column top',
        confidence: 95,
        bbox: { x0: 40, y0: 50, x1: 420, y1: 100 },
        lines: [],
      },
    ]
    const ordered = reconstructReadingOrder(blocks, 950)
    expect(ordered[0].id).toBe('b1')
    expect(ordered[1].id).toBe('b2')
  })

  it('flags low-confidence words and suggests non-destructive corrections', () => {
    const words: OcrWord[] = [
      { id: 'w1', text: 'w0rld', confidence: 62, bbox: { x0: 0, y0: 0, x1: 10, y1: 10 }, lineId: 'l1' },
      { id: 'w2', text: 'hello', confidence: 96, bbox: { x0: 12, y0: 0, x1: 22, y1: 10 }, lineId: 'l1' },
    ]
    const summary = analyzeConfidence(words, 70)
    expect(summary.lowConfidenceCount).toBe(1)
    expect(summary.suspiciousWords[0].suggestion).toBe('world')
  })
})

describe('Export System', () => {
  const sampleDoc: OcrDocument = {
    id: 'doc-1',
    name: 'sample.png',
    mimeType: 'image/png',
    fileSize: 1024,
    isPdf: false,
    pageCount: 1,
    language: 'eng',
    mode: 'quick',
    documentType: 'general',
    status: 'completed',
    createdAt: 1,
    updatedAt: 1,
    meanConfidence: 92.5,
    totalWords: 2,
    totalCharacters: 11,
    processingMs: 120,
    pages: [
      {
        pageNumber: 1,
        width: 400,
        height: 200,
        imageDataUrl: '',
        sourceType: 'image',
        status: 'completed',
        progress: 100,
        text: 'Hello world',
        editedText: 'Hello world',
        confidence: 92.5,
        lowConfidenceWordCount: 0,
        blocks: [],
        words: [],
        tables: [
          {
            id: 't1',
            pageNumber: 1,
            bbox: { x0: 0, y0: 0, x1: 100, y1: 40 },
            headers: ['Item', 'Price'],
            rows: [['Book', '$12']],
          },
        ],
      },
    ],
  }

  it('exports valid Markdown, JSON, and CSV', async () => {
    const md = await exportAsMarkdown(sampleDoc, sampleDoc.pages).text()
    expect(md).toContain('# sample.png')
    expect(md).toContain('Hello world')

    const jsonStr = await exportAsJson(sampleDoc, sampleDoc.pages).text()
    expect(JSON.parse(jsonStr).meanConfidence).toBe(92.5)

    const csv = await exportAsCsv(sampleDoc.pages).text()
    expect(csv).toContain('Item,Price')
    expect(csv).toContain('Book,$12')
  })
})
