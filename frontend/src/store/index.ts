import { configureStore } from '@reduxjs/toolkit'
import batchReducer from './slices/batchSlice'
import settingsReducer from './slices/settingsSlice'
import uiReducer from './slices/uiSlice'
import workspaceReducer from './slices/workspaceSlice'

export const store = configureStore({
  reducer: {
    settings: settingsReducer,
    workspace: workspaceReducer,
    batch: batchReducer,
    ui: uiReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false,
    }),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
