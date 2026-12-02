import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const val = bytes / 1024 ** i
  return `${val < 10 && i > 0 ? val.toFixed(1) : Math.round(val)} ${units[i]}`
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 ms'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

export function getConfidenceColor(confidence: number): string {
  if (confidence >= 85) return 'text-emerald-600 dark:text-emerald-400'
  if (confidence >= 65) return 'text-amber-600 dark:text-amber-400'
  return 'text-red-600 dark:text-red-400'
}

export function getConfidenceBg(confidence: number): string {
  if (confidence >= 85) return 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
  if (confidence >= 65) return 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
  return 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
}

export function countWordsAndChars(text: string): { words: number; characters: number } {
  const trimmed = text.trim()
  const words = trimmed ? trimmed.split(/\s+/).length : 0
  return { words, characters: text.length }
}

export function sanitizeText(input: string): string {
  // Strip null bytes and dangerous control characters while preserving newlines and tabs
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
}
