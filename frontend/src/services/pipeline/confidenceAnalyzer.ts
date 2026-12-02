import type { OcrWord } from '@/types/ocr'

export interface ConfidenceSummary {
  meanConfidence: number
  lowConfidenceCount: number
  suspiciousWords: OcrWord[]
}

export function analyzeConfidence(
  words: OcrWord[],
  lowThreshold = 70,
): ConfidenceSummary {
  if (words.length === 0) {
    return { meanConfidence: 0, lowConfidenceCount: 0, suspiciousWords: [] }
  }

  let sum = 0
  let lowCount = 0
  const suspicious: OcrWord[] = []

  const analyzed = words.map((w) => {
    sum += w.confidence
    const isLow = w.confidence < lowThreshold
    if (isLow) lowCount++

    // Identify potential OCR confusion without altering original text
    const suggestion = suggestPotentialCorrection(w.text, w.confidence)
    if (isLow || suggestion) {
      const flagged: OcrWord = {
        ...w,
        isSuspicious: true,
        suggestion,
      }
      suspicious.push(flagged)
      return flagged
    }
    return w
  })

  // Mutate in-place flags only on returned copy if needed; callers use suspiciousWords
  void analyzed

  return {
    meanConfidence: Math.round((sum / words.length) * 10) / 10,
    lowConfidenceCount: lowCount,
    suspiciousWords: suspicious,
  }
}

function suggestPotentialCorrection(text: string, confidence: number): string | undefined {
  const t = text.trim()
  if (!t || t.length < 2) return undefined

  // Mixed digits inside otherwise alphabetic words (e.g. "l0ve", "w0rld", "th1s")
  if (/^[a-zA-Z]*[015][a-zA-Z]+$/.test(t) || /^[a-zA-Z]+[015][a-zA-Z]*$/.test(t)) {
    return t.replace(/0/g, 'o').replace(/1/g, 'l').replace(/5/g, 's')
  }

  // Repeated stray punctuation
  if (confidence < 65 && /[|~^`]{2,}/.test(t)) {
    return t.replace(/[|~^`]+/g, '')
  }

  return undefined
}
