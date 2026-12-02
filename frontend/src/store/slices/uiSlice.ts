import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

export interface ToastMessage {
  id: string
  title: string
  description?: string
  variant: 'info' | 'success' | 'warning' | 'error'
}

interface UiState {
  sidebarCollapsed: boolean
  shortcutsModalOpen: boolean
  consentModalOpen: boolean
  toasts: ToastMessage[]
}

const initialState: UiState = {
  sidebarCollapsed: false,
  shortcutsModalOpen: false,
  consentModalOpen: false,
  toasts: [],
}

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    toggleSidebar(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed
    },
    setShortcutsModalOpen(state, action: PayloadAction<boolean>) {
      state.shortcutsModalOpen = action.payload
    },
    setConsentModalOpen(state, action: PayloadAction<boolean>) {
      state.consentModalOpen = action.payload
    },
    pushToast(state, action: PayloadAction<Omit<ToastMessage, 'id'>>) {
      state.toasts.push({ ...action.payload, id: crypto.randomUUID() })
    },
    dismissToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload)
    },
  },
})

export const {
  toggleSidebar,
  setShortcutsModalOpen,
  setConsentModalOpen,
  pushToast,
  dismissToast,
} = uiSlice.actions

export default uiSlice.reducer
