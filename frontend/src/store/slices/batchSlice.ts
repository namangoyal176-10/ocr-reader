import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { OcrMode, ProcessingStatus } from '@/types/ocr'

export interface BatchItem {
  id: string
  fileName: string
  fileSize: number
  mimeType: string
  status: ProcessingStatus
  progress: number
  mode: OcrMode
  language: string
  documentId?: string
  confidence?: number
  wordCount?: number
  processingMs?: number
  error?: string
}

interface BatchState {
  items: BatchItem[]
  isRunning: boolean
  concurrency: number
}

const initialState: BatchState = {
  items: [],
  isRunning: false,
  concurrency: 2,
}

const batchSlice = createSlice({
  name: 'batch',
  initialState,
  reducers: {
    enqueueBatchItems(state, action: PayloadAction<BatchItem[]>) {
      state.items.push(...action.payload)
    },
    updateBatchItem(state, action: PayloadAction<{ id: string; patch: Partial<BatchItem> }>) {
      const idx = state.items.findIndex((i) => i.id === action.payload.id)
      if (idx !== -1) {
        state.items[idx] = { ...state.items[idx], ...action.payload.patch }
      }
    },
    removeBatchItem(state, action: PayloadAction<string>) {
      state.items = state.items.filter((i) => i.id !== action.payload)
    },
    clearCompletedBatch(state) {
      state.items = state.items.filter((i) => i.status !== 'completed' && i.status !== 'cancelled')
    },
    clearAllBatch(state) {
      state.items = []
      state.isRunning = false
    },
    setBatchRunning(state, action: PayloadAction<boolean>) {
      state.isRunning = action.payload
    },
  },
})

export const {
  enqueueBatchItems,
  updateBatchItem,
  removeBatchItem,
  clearCompletedBatch,
  clearAllBatch,
  setBatchRunning,
} = batchSlice.actions

export default batchSlice.reducer
