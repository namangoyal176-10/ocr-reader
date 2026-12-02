import type { PreprocessingConfig } from '@/types/pipeline'
import { assessImageQuality, loadImageFromDataUrl } from './qualityAssessor'

export async function preprocessImageDataUrl(
  dataUrl: string,
  config: PreprocessingConfig,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageFromDataUrl(dataUrl)

  // 1. Optional manual crop
  let sx = 0
  let sy = 0
  let sw = img.naturalWidth
  let sh = img.naturalHeight
  if (config.crop) {
    sx = Math.max(0, Math.round(config.crop.x * img.naturalWidth))
    sy = Math.max(0, Math.round(config.crop.y * img.naturalHeight))
    sw = Math.max(10, Math.round(config.crop.width * img.naturalWidth))
    sh = Math.max(10, Math.round(config.crop.height * img.naturalHeight))
  }

  // 2. Upscale (2x if requested and width < 1800)
  const scale = config.upscale && sw < 1800 ? 2 : 1
  const cw = sw * scale
  const ch = sh * scale

  // 3. Determine rotation angle (manual + optional deskew)
  let totalDeg = config.manualRotationDeg || 0
  if (config.deskew) {
    const quality = await assessImageQuality(dataUrl)
    totalDeg -= quality.estimatedSkewDeg
  }

  const rad = (totalDeg * Math.PI) / 180
  const cos = Math.abs(Math.cos(rad))
  const sin = Math.abs(Math.sin(rad))
  const outW = Math.max(1, Math.round(cw * cos + ch * sin))
  const outH = Math.max(1, Math.round(cw * sin + ch * cos))

  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  // White background for rotated corners
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, outW, outH)

  ctx.save()
  ctx.translate(outW / 2, outH / 2)
  if (totalDeg !== 0) ctx.rotate(rad)
  ctx.drawImage(img, sx, sy, sw, sh, -cw / 2, -ch / 2, cw, ch)
  ctx.restore()

  const needsPixelOps =
    config.grayscale ||
    config.denoise ||
    config.contrastEnhance ||
    config.adaptiveThreshold ||
    config.sharpen ||
    config.backgroundRemoval ||
    config.perspectiveCorrection ||
    config.edgeDetectionPreview

  if (!needsPixelOps) {
    return { dataUrl: canvas.toDataURL('image/png'), width: outW, height: outH }
  }

  const imageData = ctx.getImageData(0, 0, outW, outH)
  const { data } = imageData
  const n = outW * outH

  // Convert to working grayscale or RGB
  if (config.grayscale || config.adaptiveThreshold || config.edgeDetectionPreview || config.backgroundRemoval) {
    for (let i = 0; i < data.length; i += 4) {
      const g = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
      data[i] = g
      data[i + 1] = g
      data[i + 2] = g
    }
  }

  // Background removal (local illumination normalization)
  if (config.backgroundRemoval) {
    const bg = boxBlurGray(data, outW, outH, 16)
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const norm = bg[p] > 0 ? Math.min(255, Math.round((data[i] / bg[p]) * 245)) : data[i]
      data[i] = norm
      data[i + 1] = norm
      data[i + 2] = norm
    }
  }

  // Denoise (3x3 box/median-like smoothing)
  if (config.denoise) {
    applyBoxDenoise(data, outW, outH, config.denoiseStrength)
  }

  // Contrast enhancement
  if (config.contrastEnhance) {
    const factor = config.contrastAmount
    for (let i = 0; i < data.length; i += 4) {
      data[i] = clampByte((data[i] - 128) * factor + 128)
      data[i + 1] = clampByte((data[i + 1] - 128) * factor + 128)
      data[i + 2] = clampByte((data[i + 2] - 128) * factor + 128)
    }
  }

  // Sharpening (unsharp-style 3x3 kernel)
  if (config.sharpen) {
    applySharpen(data, outW, outH, config.sharpenAmount)
  }

  // Adaptive thresholding via integral image
  if (config.adaptiveThreshold) {
    const radius = Math.max(5, Math.floor(config.thresholdBlockSize / 2))
    const integral = new Float64Array((outW + 1) * (outH + 1))
    const stride = outW + 1
    for (let y = 1; y <= outH; y++) {
      let rowSum = 0
      for (let x = 1; x <= outW; x++) {
        const val = data[((y - 1) * outW + (x - 1)) * 4]
        rowSum += val
        integral[y * stride + x] = integral[(y - 1) * stride + x] + rowSum
      }
    }
    for (let y = 0; y < outH; y++) {
      const y1 = Math.max(0, y - radius)
      const y2 = Math.min(outH - 1, y + radius)
      for (let x = 0; x < outW; x++) {
        const x1 = Math.max(0, x - radius)
        const x2 = Math.min(outW - 1, x + radius)
        const area = (x2 - x1 + 1) * (y2 - y1 + 1)
        const sum =
          integral[(y2 + 1) * stride + (x2 + 1)] -
          integral[y1 * stride + (x2 + 1)] -
          integral[(y2 + 1) * stride + x1] +
          integral[y1 * stride + x1]
        const localMean = sum / area
        const idx = (y * outW + x) * 4
        const v = data[idx] < localMean - 8 ? 0 : 255
        data[idx] = v
        data[idx + 1] = v
        data[idx + 2] = v
      }
    }
  }

  // Edge detection preview (Sobel magnitude)
  if (config.edgeDetectionPreview) {
    const copy = new Uint8ClampedArray(data)
    for (let y = 1; y < outH - 1; y++) {
      for (let x = 1; x < outW - 1; x++) {
        const p = (yy: number, xx: number) => copy[(yy * outW + xx) * 4]
        const gx =
          -p(y - 1, x - 1) +
          p(y - 1, x + 1) -
          2 * p(y, x - 1) +
          2 * p(y, x + 1) -
          p(y + 1, x - 1) +
          p(y + 1, x + 1)
        const gy =
          -p(y - 1, x - 1) -
          2 * p(y - 1, x) -
          p(y - 1, x + 1) +
          p(y + 1, x - 1) +
          2 * p(y + 1, x) +
          p(y + 1, x + 1)
        const mag = clampByte(Math.sqrt(gx * gx + gy * gy))
        const idx = (y * outW + x) * 4
        data[idx] = mag
        data[idx + 1] = Math.min(255, Math.round(mag * 1.1))
        data[idx + 2] = mag
      }
    }
  }

  // Suppress unused variable warning for n
  void n

  ctx.putImageData(imageData, 0, 0)
  return { dataUrl: canvas.toDataURL('image/png'), width: outW, height: outH }
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v)
}

function boxBlurGray(data: Uint8ClampedArray, w: number, h: number, radius: number): Float32Array {
  const out = new Float32Array(w * h)
  const step = Math.max(2, Math.floor(radius / 4))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0
      let cnt = 0
      for (let dy = -radius; dy <= radius; dy += step) {
        const yy = Math.min(h - 1, Math.max(0, y + dy))
        for (let dx = -radius; dx <= radius; dx += step) {
          const xx = Math.min(w - 1, Math.max(0, x + dx))
          sum += data[(yy * w + xx) * 4]
          cnt++
        }
      }
      out[y * w + x] = sum / cnt
    }
  }
  return out
}

function applyBoxDenoise(data: Uint8ClampedArray, w: number, h: number, strength: number) {
  const passes = Math.min(3, Math.max(1, Math.round(strength)))
  for (let pass = 0; pass < passes; pass++) {
    const src = new Uint8ClampedArray(data)
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        for (let c = 0; c < 3; c++) {
          let sum = 0
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              sum += src[((y + dy) * w + (x + dx)) * 4 + c]
            }
          }
          data[(y * w + x) * 4 + c] = Math.round(sum / 9)
        }
      }
    }
  }
}

function applySharpen(data: Uint8ClampedArray, w: number, h: number, amount: number) {
  const src = new Uint8ClampedArray(data)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4
      for (let c = 0; c < 3; c++) {
        const center = src[idx + c]
        const neighbors =
          src[((y - 1) * w + x) * 4 + c] +
          src[((y + 1) * w + x) * 4 + c] +
          src[(y * w + (x - 1)) * 4 + c] +
          src[(y * w + (x + 1)) * 4 + c]
        const sharp = center + amount * (4 * center - neighbors) * 0.25
        data[idx + c] = clampByte(sharp)
      }
    }
  }
}
