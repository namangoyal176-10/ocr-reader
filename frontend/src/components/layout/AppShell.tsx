import {
  Clock,
  FileScan,
  GitCompare,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { cn } from '@/lib/utils'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { updateSettings } from '@/store/slices/settingsSlice'
import { dismissToast, setConsentModalOpen, setShortcutsModalOpen } from '@/store/slices/uiSlice'

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/scan', label: 'New Scan', icon: FileScan },
  { to: '/workspace', label: 'OCR Workspace', icon: Sparkles },
  { to: '/batch', label: 'Batch Queue', icon: Layers },
  { to: '/history', label: 'Document History', icon: Clock },
  { to: '/compare', label: 'Engine Compare', icon: GitCompare },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function AppShell({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch()
  const settings = useAppSelector((s) => s.settings)
  const ui = useAppSelector((s) => s.ui)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const location = useLocation()

  // Close mobile nav on route change
  useEffect(() => {
    setMobileNavOpen(false)
  }, [location.pathname])

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement
    const apply = (dark: boolean) => {
      root.classList.toggle('dark', dark)
    }
    if (settings.theme === 'dark') {
      apply(true)
    } else if (settings.theme === 'light') {
      apply(false)
    } else {
      const mq = window.matchMedia('(prefers-color-scheme: dark)')
      apply(mq.matches)
      const handler = (e: MediaQueryListEvent) => apply(e.matches)
      mq.addEventListener('change', handler)
      return () => mq.removeEventListener('change', handler)
    }
  }, [settings.theme])

  // Global keyboard shortcuts (? for help)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '?' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault()
        dispatch(setShortcutsModalOpen(true))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dispatch])

  const cycleTheme = () => {
    const next = settings.theme === 'light' ? 'dark' : settings.theme === 'dark' ? 'system' : 'light'
    dispatch(updateSettings({ theme: next }))
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-[var(--border-default)] bg-[var(--bg-surface)] md:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-[var(--border-default)] px-4">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950">
            <FileScan className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <span className="text-sm font-semibold tracking-tight">Lumina OCR</span>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Document Studio
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[var(--accent-soft)] text-emerald-700 dark:text-emerald-300'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="border-t border-[var(--border-default)] p-3">
          <button
            type="button"
            onClick={() => dispatch(setConsentModalOpen(true))}
            className="flex w-full items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-left text-xs transition-colors hover:border-[var(--border-strong)]"
          >
            <ShieldCheck
              className={cn(
                'h-4 w-4 shrink-0',
                settings.serverConsentGranted ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400',
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="font-medium text-[var(--text-primary)]">
                {settings.serverConsentGranted ? 'Hybrid Privacy' : 'Local-Only Mode'}
              </div>
              <div className="truncate text-[11px] text-[var(--text-muted)]">
                {settings.serverConsentGranted ? 'Backend upload consented' : 'Zero server uploads'}
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative z-10 flex w-64 flex-col bg-[var(--bg-surface)] p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-sm font-semibold">Lumina OCR</span>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="space-y-1" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium',
                        isActive
                          ? 'bg-[var(--accent-soft)] text-emerald-700 dark:text-emerald-300'
                          : 'text-[var(--text-secondary)]',
                      )
                    }
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              {NAV_ITEMS.find((n) => n.to === location.pathname)?.label ?? 'Lumina OCR'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => dispatch(setShortcutsModalOpen(true))}
              title="Keyboard shortcuts (?)"
              aria-label="Keyboard shortcuts"
            >
              <HelpCircle className="h-4 w-4" />
              <span className="hidden sm:inline">Shortcuts</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={cycleTheme}
              title={`Theme: ${settings.theme}`}
              aria-label="Toggle color theme"
            >
              {settings.theme === 'dark' ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
              <span className="hidden capitalize sm:inline">{settings.theme}</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>

      {/* Toast Stack */}
      {ui.toasts.length > 0 && (
        <div className="fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2" aria-live="polite">
          {ui.toasts.map((t) => (
            <div
              key={t.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3 text-xs shadow-lg"
            >
              <div>
                <div className="font-semibold text-[var(--text-primary)]">{t.title}</div>
                {t.description && (
                  <div className="mt-0.5 text-[var(--text-secondary)]">{t.description}</div>
                )}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dispatch(dismissToast(t.id))}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Server Consent Modal */}
      <Dialog
        open={ui.consentModalOpen}
        onClose={() => dispatch(setConsentModalOpen(false))}
        title="Privacy & Advanced Server OCR Consent"
        description="Control whether documents may be sent to your local/configured FastAPI PaddleOCR backend."
      >
        <div className="space-y-3 text-xs text-[var(--text-secondary)]">
          <p>
            <strong>Quick Scan (Default):</strong> Runs 100% inside your browser using WebAssembly
            and Web Workers (Tesseract.js + PDF.js). No files ever leave your device.
          </p>
          <p>
            <strong>Advanced Scan / Experimental Handwriting:</strong> Uploads the selected file to{' '}
            <code className="rounded bg-[var(--bg-subtle)] px-1 py-0.5">{settings.backendUrl}</code>{' '}
            for PaddleOCR layout analysis, orientation detection, and table recognition. Temporary
            files are deleted immediately after processing.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                dispatch(updateSettings({ serverConsentGranted: false }))
                dispatch(setConsentModalOpen(false))
              }}
            >
              Keep Local-Only
            </Button>
            <Button
              size="sm"
              onClick={() => {
                dispatch(updateSettings({ serverConsentGranted: true }))
                dispatch(setConsentModalOpen(false))
              }}
            >
              Allow Backend Processing
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Keyboard Shortcuts Modal */}
      <Dialog
        open={ui.shortcutsModalOpen}
        onClose={() => dispatch(setShortcutsModalOpen(false))}
        title="Keyboard Shortcuts"
        description="Speed up your document review workflow."
      >
        <div className="space-y-2 text-xs">
          {[
            ['Ctrl / Cmd + V', 'Paste image from clipboard into New Scan'],
            ['Ctrl / Cmd + Z', 'Undo text edit in Workspace'],
            ['Ctrl / Cmd + Shift + Z', 'Redo text edit in Workspace'],
            ['Ctrl / Cmd + F', 'Find & replace in extracted text'],
            ['+', 'Zoom in document viewer'],
            ['-', 'Zoom out document viewer'],
            ['?', 'Open this shortcuts reference'],
          ].map(([key, desc]) => (
            <div
              key={key}
              className="flex items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-3 py-2"
            >
              <span className="text-[var(--text-secondary)]">{desc}</span>
              <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px]">
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </Dialog>
    </div>
  )
}
