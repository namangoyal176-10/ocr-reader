import { render, screen } from '@testing-library/react'
import axe from 'axe-core'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { PreprocessingPanel } from '@/components/preprocessing/PreprocessingPanel'
import { DashboardPage } from '@/pages/DashboardPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { store } from '@/store'
import { DEFAULT_PREPROCESSING_CONFIG } from '@/types/pipeline'

describe('UI Accessibility & Rendering', () => {
  it('renders DashboardPage without axe violations', async () => {
    const { container } = render(
      <Provider store={store}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </Provider>,
    )
    expect(screen.getByText(/Quick Scan/i)).toBeInTheDocument()
    const results = await axe.run(container)
    expect(results.violations).toEqual([])
  })

  it('renders SettingsPage without axe violations', async () => {
    const { container } = render(
      <Provider store={store}>
        <MemoryRouter>
          <SettingsPage />
        </MemoryRouter>
      </Provider>,
    )
    expect(screen.getByText(/Settings & Privacy/i)).toBeInTheDocument()
    const results = await axe.run(container)
    expect(results.violations).toEqual([])
  })

  it('renders PreprocessingPanel controls without axe violations', async () => {
    const { container } = render(
      <PreprocessingPanel
        config={DEFAULT_PREPROCESSING_CONFIG}
        onChange={() => {}}
        onReset={() => {}}
      />,
    )
    expect(screen.getByRole('switch', { name: 'Grayscale' })).toBeInTheDocument()
    const results = await axe.run(container)
    expect(results.violations).toEqual([])
  })
})
