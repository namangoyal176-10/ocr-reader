import type { ImageQualityMetrics } from '@/types/ocr'
import type { PreprocessingConfig } from '@/types/pipeline'

export function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to load image data URL'))
    img.src = dataUrl
  })
}

export async function assessImageQuality(dataUrl: string): Promise<ImageQualityMetrics> {
  const img = await loadImageFromDataUrl(dataUrl)
  // Downsample for fast analysis if huge
  const maxDim = 900
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0, w, h)
  const { data } = ctx.getImageData(0, 0, w, h)

  const gray = new Float32Array(w * h)
  let sum = 0
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
    gray[p] = g
    sum += g
  }

  const n = w * h
  const meanBrightness = sum / n

  // Standard deviation for contrast
  let varSum = 0
  for (let i = 0; i < n; i++) {
    const diff = gray[i] - meanBrightness
    varSum += diff * diff
  }
  const stdDev = Math.sqrt(varSum / n)
  const contrastScore = Math.min(100, Math.round((stdDev / 75) * 100))

  // Laplacian variance for blur detection
  let lapSum = 0
  let lapSqSum = 0
  let lapCount = 0
  for (let y = 1; y < h - 1; y++) {
    const row = y * w
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x
      const lap =
        gray[idx - w] + gray[idx + w] + gray[idx - 1] + gray[idx + 1] - 4 * gray[idx]
      lapSum += lap
      lapSqSum += lap * lap
      lapCount++
    }
  }
  const lapMean = lapCount > 0 ? lapSum / lapCount : 0
  const blurScore = lapCount > 0 ? Math.round(lapSqSum / lapCount - lapMean * lapMean) : 0

  // Lightweight skew estimation via horizontal projection variance on dark pixels
  const estimatedSkewDeg = estimateSkewAngle(gray, w, h, meanBrightness)

  const isLowResolution = img.naturalWidth < 900 || img.naturalHeight < 600
  const isBlurry = blurScore < 140
  const isLowContrast = contrastScore < 38

  const recommendations: string[] = []
  if (isLowResolution) recommendations.push('Enable Resolution Enhancement (2x upscale)')
  if (isLowContrast) recommendations.push('Enable Contrast Enhancement & Grayscale')
  if (isBlurry) recommendations.push('Enable Image Sharpening')
  if (Math.abs(estimatedSkewDeg) >= 1.0) {
    recommendations.push(`Enable Deskewing (estimated ${estimatedSkewDeg.toFixed(1)}°)`)
  }
  if (meanBrightness < 110 || isLowContrast) {
    recommendations.push('Consider Adaptive Thresholding for dark/uneven lighting')
  }
  if (recommendations.length === 0) {
    recommendations.push('Image quality is good — minimal preprocessing needed')
  }

  return {
    blurScore,
    contrastScore,
    brightnessScore: Math.round(meanBrightness),
    estimatedSkewDeg,
    isLowResolution,
    isBlurry,
    isLowContrast,
    recommendations,
  }
}

function estimateSkewAngle(gray: Float32Array, w: number, h: number, mean: number): number {
  const threshold = Math.max(40, mean - 25)
  const step = 2
  let bestAngle = 0
  let bestVariance = -1

  for (let deg = -8; deg <= 8; deg += 0.5) {
    const rad = (deg * Math.PI) / 180
    const sinA = Math.sin(rad)
    const cosA = Math.cos(rad)
    const bins = new Int32Array(h)

    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        if (gray[y * w + x] < threshold) {
          const ry = Math.round((x - w / 2) * sinA + (y - h / 2) * cosA + h / 2)
          if (ry >= 0 && ry < h) bins[ry]++
        }
      }
    }

    let bSum = 0
    let bSq = 0
    for (let i = 0; i < h; i++) {
      bSum += bins[i]
      bSq += bins[i] * bins[i]
    }
    const bMean = bSum / h
    const variance = bSq / h - bMean * bMean
    if (variance > bestVariance) {
      bestVariance = variance
      bestAngle = deg
    }
  }

  return Math.abs(bestAngle) < 0.5 ? 0 : bestAngle
}

export function recommendPreprocessingFromQuality(
  quality: ImageQualityMetrics,
  current: PreprocessingConfig,
): PreprocessingConfig {
  return {
    ...current,
    grayscale: quality.isLowContrast || quality.brightnessScore < 130,
    contrastEnhance: quality.isLowContrast,
    sharpen: quality.isBlurry,
    upscale: quality.isLowResolution,
    deskew: Math.abs(quality.estimatedSkewDeg) >= 1.0,
    adaptiveThreshold: quality.isLowContrast && quality.brightnessScore < 115,
    denoise: quality.blurScore > 1200, // high-frequency grain/noise
  }
}
