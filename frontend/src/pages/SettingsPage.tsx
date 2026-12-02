import { CheckCircle2, RefreshCw, Trash2, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Slider, Switch } from '@/components/ui/Controls'
import { clearAllHistory } from '@/db/dexie'
import { checkBackendHealth, type BackendHealth } from '@/services/pipeline/paddleClient'
import { SUPPORTED_TESSERACT_LANGUAGES } from '@/services/pipeline/tesseractWorker'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { resetSettings, updateSettings } from '@/store/slices/settingsSlice'

export function SettingsPage() {
  const dispatch = useAppDispatch()
  const settings = useAppSelector((s) => s.settings)
  const [health, setHealth] = useState<BackendHealth | null>(null)
  const [checking, setChecking] = useState(false)

  const probeBackend = async () => {
    setChecking(true)
    const res = await checkBackendHealth(settings.backendUrl)
    setHealth(res)
    setChecking(false)
  }

  useEffect(() => {
    void probeBackend()
  }, [settings.backendUrl])

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-semibold">Settings & Privacy</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Configure OCR defaults, resource limits, backend endpoint, and local storage.
        </p>
      </div>

      <Card className="space-y-4 p-5 text-xs">
        <h2 className="text-sm font-semibold">General & OCR Defaults</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block font-medium text-[var(--text-secondary)]">Theme</label>
            <select
              aria-label="Theme"
              value={settings.theme}
              onChange={(e) =>
                dispatch(updateSettings({ theme: e.target.value as 'light' | 'dark' | 'system' }))
              }
              className="h-9 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5"
            >
              <option value="system">System</option>
              <option value="light">Light (Ivory)</option>
              <option value="dark">Dark (Graphite)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block font-medium text-[var(--text-secondary)]">
              Default OCR Mode
            </label>
            <select
              aria-label="Default OCR Mode"
              value={settings.defaultMode}
              onChange={(e) =>
                dispatch(updateSettings({ defaultMode: e.target.value as 'quick' | 'advanced' }))
              }
              className="h-9 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5"
            >
              <option value="quick">Quick Scan (Local)</option>
              <option value="advanced">Advanced Scan (Backend)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block font-medium text-[var(--text-secondary)]">
              Default Language
            </label>
            <select
              aria-label="Default Language"
              value={settings.defaultLanguage}
              onChange={(e) => dispatch(updateSettings({ defaultLanguage: e.target.value }))}
              className="h-9 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5"
            >
              {SUPPORTED_TESSERACT_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <div>
            <div className="font-medium">Auto-Recommend Preprocessing</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Automatically apply quality-based filters before recognition
            </div>
          </div>
          <Switch
            checked={settings.autoPreprocessRecommend}
            onCheckedChange={(v) => dispatch(updateSettings({ autoPreprocessRecommend: v }))}
            aria-label="Auto-Recommend Preprocessing"
          />
        </div>

        <div>
          <div className="mb-1 flex justify-between">
            <span className="font-medium">Low-Confidence Highlight Threshold</span>
            <span className="font-mono">{settings.lowConfidenceThreshold}%</span>
          </div>
          <Slider
            min={40}
            max={95}
            step={5}
            value={settings.lowConfidenceThreshold}
            onChange={(v) => dispatch(updateSettings({ lowConfidenceThreshold: v }))}
            aria-label="Low confidence threshold"
          />
        </div>
      </Card>

      <Card className="space-y-4 p-5 text-xs">
        <h2 className="text-sm font-semibold">Privacy & FastAPI Backend</h2>

        <div className="flex items-center justify-between">
          <div>
            <div className="font-medium">Consent to Server-Side OCR</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Required before sending files to the Python PaddleOCR backend
            </div>
          </div>
          <Switch
            checked={settings.serverConsentGranted}
            onCheckedChange={(v) => dispatch(updateSettings({ serverConsentGranted: v }))}
            aria-label="Consent to server-side OCR"
          />
        </div>

        <div>
          <label className="mb-1 block font-medium text-[var(--text-secondary)]">
            Backend API URL
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              aria-label="Backend API URL"
              value={settings.backendUrl}
              onChange={(e) => dispatch(updateSettings({ backendUrl: e.target.value }))}
              className="h-9 flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 font-mono text-xs"
            />
            <Button variant="secondary" size="sm" onClick={probeBackend} disabled={checking}>
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
              Check
            </Button>
          </div>
          <div className="mt-2 flex items-center gap-2 text-[11px]">
            {health ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">
                  Connected (v{health.version}) · PaddleOCR:{' '}
                  {health.paddleAvailable ? 'Ready' : 'Unavailable'}
                </span>
              </>
            ) : (
              <>
                <XCircle className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span className="text-[var(--text-muted)]">
                  Backend offline (Quick Scan works 100% locally)
                </span>
              </>
            )}
          </div>
        </div>
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3 p-5 text-xs">
        <div>
          <div className="font-semibold">Local Data & Reset</div>
          <div className="text-[11px] text-[var(--text-muted)]">
            Clear IndexedDB history or restore default settings.
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => dispatch(resetSettings())}>
            Reset Settings
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              if (window.confirm('Delete all locally stored documents?')) {
                void clearAllHistory()
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear All History
          </Button>
        </div>
      </Card>
    </div>
  )
}
