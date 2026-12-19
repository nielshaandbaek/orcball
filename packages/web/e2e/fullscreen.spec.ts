import { expect, type Page, test } from '@playwright/test'
import { hex, setUp, startWithElvesKicking, tapPlayer } from './helpers'

// Fullscreen (#88). Desktop Chrome has the Fullscreen API, so the button toggles it.

test('the fullscreen button enters and leaves fullscreen, and follows Esc', async ({ page }) => {
  await page.goto('/')
  const button = page.locator('#fullscreen')
  await expect(button).toHaveText('Full screen')
  await expect(button).toHaveAttribute('aria-pressed', 'false')

  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await expect(button).toHaveText('Exit full screen')
  expect(await page.evaluate(() => document.fullscreenElement !== null)).toBe(true)

  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  expect(await page.evaluate(() => document.fullscreenElement === null)).toBe(true)

  // Leaving another way (Esc, a swipe) updates the button too.
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => document.exitFullscreen())
  await expect(button).toHaveText('Full screen')
})

test('on an iPhone the button explains Add to Home Screen instead', async ({ browser }) => {
  // An iPhone has no page fullscreen: no API, an iPhone user agent.
  const context = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' })
  const page = await context.newPage()
  await page.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }))
  await page.goto('/')
  await expect(page.locator('[data-fullscreen-hint]')).toHaveCount(0)
  await page.locator('#fullscreen').click()
  await expect(page.locator('[data-fullscreen-hint]')).toContainText('Add to Home Screen')
  await context.close()
})

// In a match on a phone or an upright tablet the score bar has no room for the button: it's in the ⋯ menu (#370).

/** Nothing in the score bar overlaps anything else in it, or runs off the screen. */
async function barFits(page: Page): Promise<void> {
  const clashes = await page.locator('.scorebar').evaluate((bar) => {
    const parts = [...bar.querySelectorAll('.team-box, .scoreline, .bar-tools > *')].map((el) => ({ name: el.className || el.id, box: el.getBoundingClientRect() }))
    const off = parts.filter(({ box }) => box.left < -0.5 || box.right > window.innerWidth + 0.5).map((p) => `${p.name} off screen`)
    const over = parts.flatMap((a, i) =>
      parts
        .slice(i + 1)
        .filter((b) => a.box.left < b.box.right - 0.5 && b.box.left < a.box.right - 0.5 && a.box.top < b.box.bottom - 0.5 && b.box.top < a.box.bottom - 0.5)
        .map((b) => `${a.name} over ${b.name}`),
    )
    return [...off, ...over]
  })
  expect(clashes).toEqual([])
}

for (const [name, viewport] of [
  ['a phone upright', { width: 390, height: 844 }],
  ['a phone in landscape', { width: 844, height: 390 }],
  ['a tablet upright', { width: 768, height: 1024 }],
] as const) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: true })

    test('full screen is in the ⋯ menu, not in the score bar', async ({ page }) => {
      // Into round 1, when the score bar is at its fullest.
      await startWithElvesKicking(page)
      await setUp(page, [['Thrower 1', 16, 9]])
      await setUp(page, [['Blitzer 1', 9, 5]])
      await hex(page, 1, 1).click()
      await tapPlayer(page, 'home-blitzer-1') // the touchback gives him the ball
      await expect(page.locator('.scorebar .left-count')).toHaveCount(2)
      await expect(page.locator('#menu-button')).toBeVisible()
      await expect(page.locator('#fullscreen')).toHaveCount(0)
      await barFits(page)

      const item = page.locator('#menu-fullscreen')
      await page.locator('#menu-button').click()
      await expect(item).toHaveText('Full screen')
      await item.click()
      await expect(item).toHaveCount(0) // a choice closes the menu
      await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true)

      await page.locator('#menu-button').click()
      await expect(item).toHaveText('Exit full screen')
      await item.click()
      await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)
    })

    test('on an iPhone the menu item shows the Home Screen hint', async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false })
        Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' })
      })
      await startWithElvesKicking(page)
      const hint = page.locator('[data-fullscreen-hint]')
      await page.locator('#menu-button').click()
      await page.locator('#menu-fullscreen').click()
      await expect(page.locator('.menu')).toHaveCount(0)
      await expect(hint).toContainText('Add to Home Screen')
      await expect(hint).toBeInViewport({ ratio: 1 })
      await page.keyboard.press('Escape')
      await expect(hint).toHaveCount(0)
    })
  })
}

test('on a tablet in landscape the button stays in the score bar', async ({ page }) => {
  await startWithElvesKicking(page)
  await expect(page.locator('.scorebar #fullscreen')).toHaveText('Full screen')
  await page.locator('#menu-button').click()
  await expect(page.locator('#menu-fullscreen')).toHaveCount(0)
})
