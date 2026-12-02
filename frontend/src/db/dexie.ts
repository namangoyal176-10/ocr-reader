import Dexie, { type EntityTable } from 'dexie'
import type { OcrDocument } from '@/types/ocr'

export interface StoredDocument extends OcrDocument {
  searchableText: string
}

class LuminaOcrDatabase extends Dexie {
  documents!: EntityTable<StoredDocument, 'id'>

  constructor() {
    super('lumina_ocr_db')
    this.version(1).stores({
      documents: 'id, name, createdAt, updatedAt, mode, language, documentType, status',
    })
  }
}

export const db = new LuminaOcrDatabase()

export async function saveDocumentToHistory(doc: OcrDocument): Promise<void> {
  const searchableText = doc.pages
    .map((p) => p.editedText || p.text)
    .join('\n')
    .toLowerCase()

  await db.documents.put({
    ...doc,
    searchableText,
  })
}

export async function getDocumentById(id: string): Promise<StoredDocument | undefined> {
  return db.documents.get(id)
}

export async function listRecentDocuments(limit = 50): Promise<StoredDocument[]> {
  return db.documents.orderBy('updatedAt').reverse().limit(limit).toArray()
}

export async function searchHistoryDocuments(query: string): Promise<StoredDocument[]> {
  const q = query.trim().toLowerCase()
  const all = await db.documents.orderBy('updatedAt').reverse().toArray()
  if (!q) return all
  return all.filter(
    (doc) =>
      doc.name.toLowerCase().includes(q) ||
      doc.searchableText.includes(q) ||
      doc.documentType.toLowerCase().includes(q),
  )
}

export async function deleteDocumentFromHistory(id: string): Promise<void> {
  await db.documents.delete(id)
}

export async function clearAllHistory(): Promise<void> {
  await db.documents.clear()
}
