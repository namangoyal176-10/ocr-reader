import type { OcrDocument, OcrMode } from '@/types/ocr'
import type { PreprocessingConfig } from '@/types/pipeline'

export interface BackendHealth {
  status: string
  paddleAvailable: boolean
  version: string
  supportedLanguages: string[]
}

export async function checkBackendHealth(baseUrl: string): Promise<BackendHealth | null> {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3000)
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/v1/health`, {
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!res.ok) return null
    return (await res.json()) as BackendHealth
  } catch {
    return null
  }
}

export async function runBackendOcr(
  file: File,
  options: {
    baseUrl: string
    language: string
    mode: OcrMode
    preprocessing: PreprocessingConfig
    selectedPages?: number[]
    signal?: AbortSignal
    onProgress?: (progress: number, message: string) => void
  },
): Promise<OcrDocument> {
  const { baseUrl, language, mode, preprocessing, selectedPages, signal, onProgress } = options
  const root = baseUrl.replace(/\/$/, '')

  const formData = new FormData()
  formData.append('file', file)
  formData.append('language', language)
  formData.append('mode', mode)
  formData.append('preprocessing_json', JSON.stringify(preprocessing))
  if (selectedPages && selectedPages.length > 0) {
    formData.append('selected_pages', selectedPages.join(','))
  }

  onProgress?.(10, 'Uploading document to FastAPI backend...')
  const submitRes = await fetch(`${root}/api/v1/ocr/process`, {
    method: 'POST',
    body: formData,
    signal,
  })

  if (!submitRes.ok) {
    const errBody = await submitRes.text()
    throw new Error(errBody || `Backend returned HTTP ${submitRes.status}`)
  }

  const submitData = (await submitRes.json()) as { job_id: string }
  const jobId = submitData.job_id

  // Poll job status until completed/failed/cancelled
  while (true) {
    if (signal?.aborted) {
      await fetch(`${root}/api/v1/ocr/jobs/${jobId}`, { method: 'DELETE' }).catch(() => {})
      throw new DOMException('Backend OCR cancelled', 'AbortError')
    }

    const statusRes = await fetch(`${root}/api/v1/ocr/jobs/${jobId}`, { signal })
    if (!statusRes.ok) {
      throw new Error(`Failed to fetch job status (${statusRes.status})`)
    }
    const job = (await statusRes.json()) as {
      status: string
      progress: number
      message: string
      result?: OcrDocument
      error?: string
    }

    onProgress?.(job.progress, job.message)

    if (job.status === 'completed' && job.result) {
      return job.result
    }
    if (job.status === 'error') {
      throw new Error(job.error || 'Backend OCR failed')
    }
    if (job.status === 'cancelled') {
      throw new DOMException('Backend OCR cancelled', 'AbortError')
    }

    await new Promise((r) => setTimeout(r, 450))
  }
}
