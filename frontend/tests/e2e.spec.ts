import { expect, test } from '@playwright/test'

test.describe('Lumina OCR E2E', () => {
  test('navigates all main routes without runtime errors and supports mobile viewport', async ({
    page,
  }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await page.goto('/')
    await expect(page.getByText('Quick Scan (Tesseract.js)')).toBeVisible()

    const navLabels = [
      'New Scan',
      'OCR Workspace',
      'Batch Queue',
      'Document History',
      'Engine Compare',
      'Settings',
    ]

    for (const label of navLabels) {
      await page.getByRole('link', { name: label }).click()
      await expect(page.locator('main')).toBeVisible()
    }

    // Theme toggle check
    await page.getByRole('button', { name: 'Toggle color theme' }).click()
    await expect(page.locator('html')).toBeVisible()

    // Mobile responsiveness check (375x812)
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible()

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(hasHorizontalOverflow).toBe(false)
    expect(pageErrors).toEqual([])
  })
})
