export interface CropRect {
  x: number // normalized 0..1
  y: number
  width: number
  height: number
}

export interface PreprocessingConfig {
  grayscale: boolean
  denoise: boolean
  denoiseStrength: number // 1..3
  contrastEnhance: boolean
  contrastAmount: number // 0.5..2.5
  adaptiveThreshold: boolean
  thresholdBlockSize: number // odd: 11, 15, 21
  sharpen: boolean
  sharpenAmount: number // 0.2..2.0
  autoRotate: boolean
  manualRotationDeg: number // 0, 90, 180, 270 or fine angle
  deskew: boolean
  perspectiveCorrection: boolean
  backgroundRemoval: boolean
  upscale: boolean
  edgeDetectionPreview: boolean
  crop: CropRect | null
}

export const DEFAULT_PREPROCESSING_CONFIG: PreprocessingConfig = {
  grayscale: false,
  denoise: false,
  denoiseStrength: 1,
  contrastEnhance: false,
  contrastAmount: 1.25,
  adaptiveThreshold: false,
  thresholdBlockSize: 15,
  sharpen: false,
  sharpenAmount: 0.8,
  autoRotate: false,
  manualRotationDeg: 0,
  deskew: false,
  perspectiveCorrection: false,
  backgroundRemoval: false,
  upscale: false,
  edgeDetectionPreview: false,
  crop: null,
}

export type PipelineStage =
  | 'file_input'
  | 'validation'
  | 'type_detection'
  | 'pdf_or_image_decode'
  | 'quality_assessment'
  | 'preprocessing'
  | 'text_detection'
  | 'recognition'
  | 'layout_reconstruction'
  | 'confidence_analysis'
  | 'completed'

export interface PipelineProgressEvent {
  stage: PipelineStage
  pageNumber: number
  totalPages: number
  progress: number // 0..100
  message: string
}

export interface AppSettings {
  theme: 'light' | 'dark' | 'system'
  defaultMode: 'quick' | 'advanced'
  defaultLanguage: string
  backendUrl: string
  serverConsentGranted: boolean
  autoPreprocessRecommend: boolean
  lowConfidenceThreshold: number // default 70
  maxFileSizeMb: number
  maxPdfPages: number
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  defaultMode: 'quick',
  defaultLanguage: 'eng',
  backendUrl: 'http://localhost:8000',
  serverConsentGranted: false,
  autoPreprocessRecommend: true,
  lowConfidenceThreshold: 70,
  maxFileSizeMb: 50,
  maxPdfPages: 100,
}
