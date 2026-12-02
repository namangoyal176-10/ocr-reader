export interface FileValidationResult {
  valid: boolean
  isPdf: boolean
  mimeType: string
  detectedFormat: string
  fileSize: number
  width?: number
  height?: number
  error?: string
}

const ALLOWED_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'tif',
  'tiff',
  'bmp',
  'pdf',
])

function matchMagicBytes(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null
  // PDF: %PDF
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return 'pdf'
  }
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'png'
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg'
  }
  // BMP: 42 4D
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'bmp'
  }
  // TIFF: II*\0 (49 49 2A 00) or MM\0* (4D 4D 00 2A)
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)
  ) {
    return 'tiff'
  }
  // WEBP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp'
  }
  return null
}

export async function validateDocumentFile(
  file: File,
  maxSizeMb = 50,
): Promise<FileValidationResult> {
  const maxBytes = maxSizeMb * 1024 * 1024
  if (file.size === 0) {
    return {
      valid: false,
      isPdf: false,
      mimeType: file.type,
      detectedFormat: 'unknown',
      fileSize: 0,
      error: 'File is empty (0 bytes).',
    }
  }
  if (file.size > maxBytes) {
    return {
      valid: false,
      isPdf: false,
      mimeType: file.type,
      detectedFormat: 'unknown',
      fileSize: file.size,
      error: `File exceeds the ${maxSizeMb} MB limit.`,
    }
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      isPdf: false,
      mimeType: file.type,
      detectedFormat: ext,
      fileSize: file.size,
      error: `Unsupported file extension ".${ext}". Supported: JPG, PNG, WEBP, TIFF, BMP, PDF.`,
    }
  }

  const headerBuf = await file.slice(0, 16).arrayBuffer()
  const detectedFormat = matchMagicBytes(new Uint8Array(headerBuf))
  if (!detectedFormat) {
    return {
      valid: false,
      isPdf: false,
      mimeType: file.type,
      detectedFormat: 'invalid',
      fileSize: file.size,
      error: 'File signature does not match a valid image or PDF document.',
    }
  }

  const isPdf = detectedFormat === 'pdf'
  if (!isPdf) {
    try {
      const dims = await readImageDimensions(file)
      return {
        valid: true,
        isPdf: false,
        mimeType: file.type || `image/${detectedFormat}`,
        detectedFormat,
        fileSize: file.size,
        width: dims.width,
        height: dims.height,
      }
    } catch {
      return {
        valid: false,
        isPdf: false,
        mimeType: file.type,
        detectedFormat,
        fileSize: file.size,
        error: 'Image could not be decoded. The file may be corrupted.',
      }
    }
  }

  return {
    valid: true,
    isPdf: true,
    mimeType: 'application/pdf',
    detectedFormat: 'pdf',
    fileSize: file.size,
  }
}

export function readImageDimensions(file: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const dims = { width: img.naturalWidth, height: img.naturalHeight }
      URL.revokeObjectURL(url)
      if (dims.width === 0 || dims.height === 0) {
        reject(new Error('Invalid image dimensions'))
      } else {
        resolve(dims)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Failed to decode image'))
    }
    img.src = url
  })
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })
}
