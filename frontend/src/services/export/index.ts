import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx'
import { jsPDF } from 'jspdf'
import type { OcrDocument, PageResult } from '@/types/ocr'

export type ExportFormat = 'txt' | 'md' | 'json' | 'csv' | 'html' | 'docx' | 'pdf'
export type ExportScope = 'document' | 'page'

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function baseName(docName: string, scope: ExportScope, pageNumber?: number): string {
  const clean = docName.replace(/\.[^/.]+$/, '') || 'document'
  return scope === 'page' && pageNumber ? `${clean}_page_${pageNumber}` : clean
}

export function exportAsTxt(_doc: OcrDocument, pages: PageResult[]): Blob {
  const content = pages
    .map((p) => (pages.length > 1 ? `--- Page ${p.pageNumber} ---\n${p.editedText}` : p.editedText))
    .join('\n\n')
  return new Blob([content], { type: 'text/plain;charset=utf-8' })
}

export function exportAsMarkdown(doc: OcrDocument, pages: PageResult[]): Blob {
  const header = `# ${doc.name}\n\n- **Mode:** ${doc.mode}\n- **Language:** ${doc.language}\n- **Mean Confidence:** ${doc.meanConfidence}%\n- **Pages:** ${pages.length}\n\n---\n\n`
  const body = pages
    .map((p) => {
      const heading = pages.length > 1 ? `## Page ${p.pageNumber}\n\n` : ''
      if (p.blocks.length > 0) {
        const formatted = p.blocks
          .map((b) => {
            if (b.category === 'heading') return `### ${b.text}`
            return b.text
          })
          .join('\n\n')
        return heading + formatted
      }
      return heading + p.editedText
    })
    .join('\n\n')
  return new Blob([header + body], { type: 'text/markdown;charset=utf-8' })
}

export function exportAsJson(doc: OcrDocument, pages: PageResult[]): Blob {
  const payload = {
    id: doc.id,
    name: doc.name,
    mode: doc.mode,
    language: doc.language,
    documentType: doc.documentType,
    meanConfidence: doc.meanConfidence,
    totalWords: doc.totalWords,
    extractedFields: doc.extractedFields ?? null,
    pages: pages.map((p) => ({
      pageNumber: p.pageNumber,
      width: p.width,
      height: p.height,
      sourceType: p.sourceType,
      confidence: p.confidence,
      text: p.editedText,
      blocks: p.blocks,
      tables: p.tables,
    })),
  }
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function exportAsCsv(pages: PageResult[]): Blob {
  const escapeCell = (cell: string) => {
    const clean = cell.replace(/"/g, '""')
    return /[",\n]/.test(clean) ? `"${clean}"` : clean
  }

  const lines: string[] = []
  const tables = pages.flatMap((p) => p.tables)

  if (tables.length > 0) {
    tables.forEach((tbl, idx) => {
      if (idx > 0) lines.push('')
      lines.push(tbl.headers.map(escapeCell).join(','))
      tbl.rows.forEach((row) => lines.push(row.map(escapeCell).join(',')))
    })
  } else {
    // Fallback: export page, line number, text, confidence
    lines.push('page,line,text,confidence')
    pages.forEach((p) => {
      p.editedText.split('\n').forEach((line, idx) => {
        lines.push(`${p.pageNumber},${idx + 1},${escapeCell(line)},${p.confidence}`)
      })
    })
  }

  return new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
}

export function exportAsHtml(doc: OcrDocument, pages: PageResult[]): Blob {
  const escapeHtml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  const sections = pages
    .map((p) => {
      const title = pages.length > 1 ? `<h2>Page ${p.pageNumber}</h2>` : ''
      const paras = p.editedText
        .split(/\n{2,}/)
        .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br/>')}</p>`)
        .join('\n')
      return `<section>${title}${paras}</section>`
    })
    .join('\n<hr/>\n')

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(doc.name)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 780px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #18181b; }
  header { border-bottom: 1px solid #e4e4e7; padding-bottom: 12px; margin-bottom: 24px; }
  .meta { font-size: 13px; color: #71717a; }
</style>
</head>
<body>
  <header>
    <h1>${escapeHtml(doc.name)}</h1>
    <div class="meta">Mode: ${doc.mode} · Language: ${doc.language} · Confidence: ${doc.meanConfidence}%</div>
  </header>
  ${sections}
</body>
</html>`

  return new Blob([html], { type: 'text/html;charset=utf-8' })
}

export async function exportAsDocx(doc: OcrDocument, pages: PageResult[]): Promise<Blob> {
  const children: Paragraph[] = [
    new Paragraph({
      text: doc.name,
      heading: HeadingLevel.HEADING_1,
    }),
  ]

  pages.forEach((p, idx) => {
    if (pages.length > 1) {
      children.push(
        new Paragraph({
          text: `Page ${p.pageNumber}`,
          heading: HeadingLevel.HEADING_2,
        }),
      )
    }
    p.editedText.split('\n').forEach((line) => {
      children.push(
        new Paragraph({
          children: [new TextRun(line)],
        }),
      )
    })
    if (idx < pages.length - 1) {
      children.push(new Paragraph({ text: '' }))
    }
  })

  const docxDoc = new Document({
    sections: [{ children }],
  })
  return Packer.toBlob(docxDoc)
}

export async function exportAsSearchablePdf(
  _doc: OcrDocument,
  pages: PageResult[],
): Promise<Blob> {
  const first = pages[0]
  const initOrientation = first && first.width > first.height ? 'landscape' : 'portrait'
  const pdf = new jsPDF({
    orientation: initOrientation,
    unit: 'pt',
    format: 'a4',
  })

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i]
    const w = page.width || 595
    const h = page.height || 842
    const orientation = w > h ? 'landscape' : 'portrait'

    if (i > 0) {
      pdf.addPage([w, h], orientation)
    } else {
      pdf.deletePage(1)
      pdf.addPage([w, h], orientation)
    }

    // Draw background image
    if (page.imageDataUrl) {
      try {
        pdf.addImage(page.imageDataUrl, 'PNG', 0, 0, w, h, undefined, 'FAST')
      } catch {
        // Fallback if image format isn't PNG
        pdf.addImage(page.imageDataUrl, 'JPEG', 0, 0, w, h, undefined, 'FAST')
      }
    }

    // Overlay invisible selectable text at word bounding boxes (PDF rendering mode 3 = invisible)
    pdf.setTextColor(0, 0, 0)
    const internalPdf = pdf as unknown as {
      internal: { write: (cmd: string) => void }
    }
    internalPdf.internal.write('3 Tr')

    if (page.words.length > 0) {
      for (const word of page.words) {
        const boxHeight = Math.max(8, word.bbox.y1 - word.bbox.y0)
        pdf.setFontSize(boxHeight * 0.85)
        pdf.text(word.text, word.bbox.x0, word.bbox.y1)
      }
    } else if (page.editedText) {
      pdf.setFontSize(11)
      pdf.text(page.editedText, 36, 48, { maxWidth: Math.max(200, w - 72) })
    }

    internalPdf.internal.write('0 Tr')
  }

  return pdf.output('blob')
}

export async function exportDocument(
  doc: OcrDocument,
  format: ExportFormat,
  scope: ExportScope = 'document',
  pageNumber?: number,
): Promise<void> {
  const targetPages =
    scope === 'page' && pageNumber
      ? doc.pages.filter((p) => p.pageNumber === pageNumber)
      : doc.pages

  if (targetPages.length === 0) return

  const stem = baseName(doc.name, scope, pageNumber)
  let blob: Blob

  switch (format) {
    case 'txt':
      blob = exportAsTxt(doc, targetPages)
      break
    case 'md':
      blob = exportAsMarkdown(doc, targetPages)
      break
    case 'json':
      blob = exportAsJson(doc, targetPages)
      break
    case 'csv':
      blob = exportAsCsv(targetPages)
      break
    case 'html':
      blob = exportAsHtml(doc, targetPages)
      break
    case 'docx':
      blob = await exportAsDocx(doc, targetPages)
      break
    case 'pdf':
      blob = await exportAsSearchablePdf(doc, targetPages)
      break
  }

  triggerDownload(blob, `${stem}.${format}`)
}
