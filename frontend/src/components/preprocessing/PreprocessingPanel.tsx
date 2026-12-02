import { RotateCcw, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Slider, Switch } from '@/components/ui/Controls'
import type { ImageQualityMetrics } from '@/types/ocr'
import type { PreprocessingConfig } from '@/types/pipeline'

interface PreprocessingPanelProps {
  config: PreprocessingConfig
  quality?: ImageQualityMetrics
  onChange: (patch: Partial<PreprocessingConfig>) => void
  onReset: () => void
  onAutoRecommend?: () => void
}

export function PreprocessingPanel({
  config,
  quality,
  onChange,
  onReset,
  onAutoRecommend,
}: PreprocessingPanelProps) {
  const toggles: Array<{ key: keyof PreprocessingConfig; label: string; desc: string }> = [
    { key: 'grayscale', label: 'Grayscale', desc: 'Luminance normalization' },
    { key: 'denoise', label: 'Noise Reduction', desc: 'Smooth grain & speckles' },
    { key: 'contrastEnhance', label: 'Contrast Boost', desc: 'Stretch tonal range' },
    { key: 'adaptiveThreshold', label: 'Adaptive Threshold', desc: 'Binarize uneven lighting' },
    { key: 'sharpen', label: 'Sharpening', desc: 'Crisp text edges' },
    { key: 'deskew', label: 'Auto Deskew', desc: 'Correct slight tilt' },
    { key: 'autoRotate', label: 'Auto Orientation', desc: 'Detect 90°/180°/270°' },
    { key: 'perspectiveCorrection', label: 'Perspective Fix', desc: 'Flatten angled shots' },
    { key: 'backgroundRemoval', label: 'Background Removal', desc: 'Normalize paper tone' },
    { key: 'upscale', label: '2× Upscale', desc: 'Enhance low-res scans' },
    { key: 'edgeDetectionPreview', label: 'Edge Detection', desc: 'Sobel edge overlay' },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Image Preprocessing
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Configure computer vision filters before OCR recognition.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onAutoRecommend && (
            <Button type="button" variant="secondary" size="sm" onClick={onAutoRecommend}>
              <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
              Auto-Recommend
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        </div>
      </div>

      {quality && (
        <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3 text-xs">
          <div className="flex flex-wrap gap-4 font-medium text-[var(--text-primary)]">
            <span>Sharpness: {quality.blurScore}</span>
            <span>Contrast: {quality.contrastScore}%</span>
            <span>Brightness: {quality.brightnessScore}/255</span>
            <span>Est. Skew: {quality.estimatedSkewDeg.toFixed(1)}°</span>
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[var(--text-secondary)]">
            {quality.recommendations.map((rec, i) => (
              <li key={i}>{rec}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {toggles.map((item) => (
          <label
            key={item.key}
            className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
          >
            <div>
              <div className="font-medium text-[var(--text-primary)]">{item.label}</div>
              <div className="text-[11px] text-[var(--text-muted)]">{item.desc}</div>
            </div>
            <Switch
              checked={Boolean(config[item.key])}
              onCheckedChange={(checked) => onChange({ [item.key]: checked })}
              aria-label={item.label}
            />
          </label>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 sm:grid-cols-3">
        <div>
          <div className="mb-1 flex justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Manual Rotation</span>
            <span className="font-mono">{config.manualRotationDeg}°</span>
          </div>
          <Slider
            min={-180}
            max={180}
            step={5}
            value={config.manualRotationDeg}
            onChange={(v) => onChange({ manualRotationDeg: v })}
            aria-label="Manual rotation angle"
          />
        </div>
        <div>
          <div className="mb-1 flex justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Contrast Factor</span>
            <span className="font-mono">{config.contrastAmount.toFixed(2)}×</span>
          </div>
          <Slider
            min={0.6}
            max={2.4}
            step={0.05}
            value={config.contrastAmount}
            onChange={(v) => onChange({ contrastAmount: v })}
            aria-label="Contrast factor"
          />
        </div>
        <div>
          <div className="mb-1 flex justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Sharpen Strength</span>
            <span className="font-mono">{config.sharpenAmount.toFixed(1)}</span>
          </div>
          <Slider
            min={0.2}
            max={2.0}
            step={0.1}
            value={config.sharpenAmount}
            onChange={(v) => onChange({ sharpenAmount: v })}
            aria-label="Sharpen strength"
          />
        </div>
      </div>
    </div>
  )
}
