import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { OcrDocument, PageResult } from '@/types/ocr'
import { DEFAULT_PREPROCESSING_CONFIG, type PreprocessingConfig } from '@/types/pipeline'

export type OverlayMode = 'none' | 'boxes' | 'confidence' | 'heatmap'

interface TextHistory {
  past: string[]
  future: string[]
}

interface WorkspaceState {
  activeDocument: OcrDocument | null
  activePageNumber: number
  selectedWordId: string | null
  hoveredWordId: string | null
  zoom: number
  rotationDeg: number
  overlayMode: OverlayMode
  preprocessing: PreprocessingConfig
  textHistory: Record<number, TextHistory>
  isProcessing: boolean
  pipelineMessage: string
  pipelineProgress: number
}

const initialState: WorkspaceState = {
  activeDocument: null,
  activePageNumber: 1,
  selectedWordId: null,
  hoveredWordId: null,
  zoom: 1,
  rotationDeg: 0,
  overlayMode: 'boxes',
  preprocessing: DEFAULT_PREPROCESSING_CONFIG,
  textHistory: {},
  isProcessing: false,
  pipelineMessage: '',
  pipelineProgress: 0,
}

const workspaceSlice = createSlice({
  name: 'workspace',
  initialState,
  reducers: {
    setActiveDocument(state, action: PayloadAction<OcrDocument | null>) {
      state.activeDocument = action.payload
      state.activePageNumber = 1
      state.selectedWordId = null
      state.hoveredWordId = null
      state.zoom = 1
      state.rotationDeg = 0
      state.textHistory = {}
    },
    setActivePageNumber(state, action: PayloadAction<number>) {
      state.activePageNumber = action.payload
      state.selectedWordId = null
    },
    updatePageResult(state, action: PayloadAction<{ pageNumber: number; patch: Partial<PageResult> }>) {
      if (!state.activeDocument) return
      const idx = state.activeDocument.pages.findIndex(
        (p) => p.pageNumber === action.payload.pageNumber,
      )
      if (idx !== -1) {
        state.activeDocument.pages[idx] = {
          ...state.activeDocument.pages[idx],
          ...action.payload.patch,
        }
      }
    },
    editPageText(state, action: PayloadAction<{ pageNumber: number; nextText: string; recordHistory?: boolean }>) {
      if (!state.activeDocument) return
      const page = state.activeDocument.pages.find((p) => p.pageNumber === action.payload.pageNumber)
      if (!page) return

      const shouldRecord = action.payload.recordHistory !== false
      if (shouldRecord && page.editedText !== action.payload.nextText) {
        const hist = state.textHistory[action.payload.pageNumber] ?? { past: [], future: [] }
        hist.past = [...hist.past.slice(-49), page.editedText]
        hist.future = []
        state.textHistory[action.payload.pageNumber] = hist
      }

      page.editedText = action.payload.nextText
      state.activeDocument.updatedAt = Date.now()
      const allText = state.activeDocument.pages.map((p) => p.editedText).join('\n')
      const trimmed = allText.trim()
      state.activeDocument.totalWords = trimmed ? trimmed.split(/\s+/).length : 0
      state.activeDocument.totalCharacters = allText.length
    },
    undoPageText(state, action: PayloadAction<number>) {
      if (!state.activeDocument) return
      const page = state.activeDocument.pages.find((p) => p.pageNumber === action.payload)
      const hist = state.textHistory[action.payload]
      if (!page || !hist || hist.past.length === 0) return

      const previous = hist.past[hist.past.length - 1]
      hist.past = hist.past.slice(0, -1)
      hist.future = [page.editedText, ...hist.future]
      page.editedText = previous
    },
    redoPageText(state, action: PayloadAction<number>) {
      if (!state.activeDocument) return
      const page = state.activeDocument.pages.find((p) => p.pageNumber === action.payload)
      const hist = state.textHistory[action.payload]
      if (!page || !hist || hist.future.length === 0) return

      const next = hist.future[0]
      hist.future = hist.future.slice(1)
      hist.past = [...hist.past, page.editedText]
      page.editedText = next
    },
    setSelectedWordId(state, action: PayloadAction<string | null>) {
      state.selectedWordId = action.payload
    },
    setHoveredWordId(state, action: PayloadAction<string | null>) {
      state.hoveredWordId = action.payload
    },
    setZoom(state, action: PayloadAction<number>) {
      state.zoom = Math.max(0.25, Math.min(4, action.payload))
    },
    setRotationDeg(state, action: PayloadAction<number>) {
      state.rotationDeg = ((action.payload % 360) + 360) % 360
    },
    setOverlayMode(state, action: PayloadAction<OverlayMode>) {
      state.overlayMode = action.payload
    },
    updatePreprocessing(state, action: PayloadAction<Partial<PreprocessingConfig>>) {
      state.preprocessing = { ...state.preprocessing, ...action.payload }
    },
    resetPreprocessing(state) {
      state.preprocessing = DEFAULT_PREPROCESSING_CONFIG
    },
    setPipelineState(
      state,
      action: PayloadAction<{ isProcessing: boolean; message?: string; progress?: number }>,
    ) {
      state.isProcessing = action.payload.isProcessing
      if (action.payload.message !== undefined) state.pipelineMessage = action.payload.message
      if (action.payload.progress !== undefined) state.pipelineProgress = action.payload.progress
    },
  },
})

export const {
  setActiveDocument,
  setActivePageNumber,
  updatePageResult,
  editPageText,
  undoPageText,
  redoPageText,
  setSelectedWordId,
  setHoveredWordId,
  setZoom,
  setRotationDeg,
  setOverlayMode,
  updatePreprocessing,
  resetPreprocessing,
  setPipelineState,
} = workspaceSlice.actions

export default workspaceSlice.reducer
