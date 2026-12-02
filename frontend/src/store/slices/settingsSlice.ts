import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { DEFAULT_SETTINGS, type AppSettings } from '@/types/pipeline'

const STORAGE_KEY = 'lumina_ocr_settings_v1'

function loadInitialSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SETTINGS
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
  } catch {
    return DEFAULT_SETTINGS
  }
}

function persistSettings(settings: AppSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Ignore storage quota errors
  }
}

const settingsSlice = createSlice({
  name: 'settings',
  initialState: loadInitialSettings(),
  reducers: {
    updateSettings(state, action: PayloadAction<Partial<AppSettings>>) {
      const next = { ...state, ...action.payload }
      persistSettings(next)
      return next
    },
    resetSettings() {
      persistSettings(DEFAULT_SETTINGS)
      return DEFAULT_SETTINGS
    },
  },
})

export const { updateSettings, resetSettings } = settingsSlice.actions
export default settingsSlice.reducer
