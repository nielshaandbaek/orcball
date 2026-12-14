import { expect, type Page, test } from '@playwright/test'
import { hex, token } from './helpers'

// Pinch to zoom the pitch only (#366), on a phone in landscape.
test.use({ viewport: { width: 844, height: 390 }, hasTouch: true })

type Point = [number, number]

/**
 * Two fingers on the pitch moving from `from` to `to` (in page pixels), as
 * touch pointer events, then the click a lifted finger may send. The same in
 * every browser, so WebKit is checked too.
 */
async function pinch(page: Page, from: [Point, Point], to: [Point, Point]): Promise<void> {
  await page.evaluate(
    ({ from, to }) => {
      // On the pitch itself: at this size the setup panel lies over part of it.
      const target = document.querySelector('.board')!
      const fire = (type: string, id: number, [x, y]: number[]) =>
        target.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, bubbles: true, cancelable: true }))
      fire('pointerdown', 1, from[0])
      fire('pointerdown', 2, from[1])
      for (let i = 1; i <= 6; i++) {
        const at = (k: 0 | 1) => [0, 1].map((d) => from[k][d]! + ((to[k][d]! - from[k][d]!) * i) / 6)
        fire('pointermove', 1, at(0))
        fire('pointermove', 2, at(1))
      }
      fire('pointerup', 1, to[0])
      fire('pointerup', 2, to[1])
      target.dispatchEvent(new MouseEvent('click', { clientX: to[0][0], clientY: to[0][1], bubbles: true, cancelable: true }))
    },
    { from, to },
  )
}

async function box(page: Page, selector: string) {
  return (await page.locator(selector).first().boundingBox())!
}

/** A tap at the middle of a hex, as on a touch screen. */
async function tapHex(page: Page, col: number, row: number): Promise<void> {
  const b = (await hex(page, col, row).boundingBox())!
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
}

test('two fingers zoom and pan the pitch only; taps still land, and 1× goes back', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start match' }).click()
  await expect(page.locator('.setup h2')).toContainText('set up')
  const bench = page.locator('[data-bench]').first()
  const name = (await bench.textContent())!
  const playerId = (await bench.getAttribute('data-bench'))!
  // A player is picked to set up: a pinch must not put him down.
  await bench.click()

  const frame = await box(page, '.board-frame')
  const scorebar = await box(page, '.scorebar')
  const foot = await box(page, '.board-foot')
  const mid: Point = [frame.x + frame.width / 2, frame.y + frame.height / 2]
  // Spread from 60 px apart to 120: twice the size, about the middle.
  await pinch(page, [[mid[0] - 30, mid[1]], [mid[0] + 30, mid[1]]], [[mid[0] - 60, mid[1]], [mid[0] + 60, mid[1]]])

  await expect(page.locator('.board-frame')).toHaveAttribute('data-zoomed', 'true')
  const zoomed = await box(page, '.board-zoom')
  expect(zoomed.width).toBeCloseTo(frame.width * 2, 0)
  expect(zoomed.x + zoomed.width / 2).toBeCloseTo(mid[0], 0)
  // Only the pitch: the frame, the score bar and the row under the pitch are where they were.
  expect(await box(page, '.board-frame')).toEqual(frame)
  expect(await box(page, '.scorebar')).toEqual(scorebar)
  expect(await box(page, '.board-foot')).toEqual(foot)
  // The pinch put nobody down.
  await expect(page.locator('[data-bench]', { hasText: name })).toHaveCount(1)
  await expect(token(page, playerId)).toHaveCount(0)

  // Two fingers moving together pan; never past the pitch's edge.
  await pinch(page, [[mid[0] - 60, mid[1]], [mid[0] + 60, mid[1]]], [[mid[0] + 2000, mid[1]], [mid[0] + 2120, mid[1]]])
  expect((await box(page, '.board-zoom')).x).toBeCloseTo(frame.x, 0)
  await pinch(page, [[mid[0] - 60, mid[1]], [mid[0] + 60, mid[1]]], [[mid[0] - 400, mid[1]], [mid[0] - 280, mid[1]]])
  const panned = await box(page, '.board-zoom')
  expect(panned.x).toBeLessThan(frame.x)
  expect(panned.x + panned.width).toBeGreaterThanOrEqual(frame.x + frame.width - 1)

  // A tap at this zoom lands on the hex under the finger.
  await page.waitForTimeout(500)
  const setter = playerId.startsWith('away-') ? [12, 5] : [7, 5]
  await page.locator('[data-bench]', { hasText: name }).click()
  await tapHex(page, setter[0]!, setter[1]!)
  await expect(token(page, playerId)).toHaveCount(1)
  const placed = (await token(page, playerId).locator('circle').boundingBox())!
  const target = (await hex(page, setter[0]!, setter[1]!).boundingBox())!
  expect(Math.abs(placed.x + placed.width / 2 - (target.x + target.width / 2))).toBeLessThan(target.width / 3)

  // The button goes back to the whole pitch, and goes.
  await page.locator('[data-zoom-reset]').click()
  await expect(page.locator('.board-frame')).not.toHaveAttribute('data-zoomed', 'true')
  expect(await box(page, '.board-zoom')).toEqual(frame)
  await expect(page.locator('[data-zoom-reset]')).toHaveCount(0)
})

test('a real two-finger pinch on the pitch zooms the pitch, not the page (Chromium)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'touch input through the DevTools protocol')
  await page.goto('/')
  await page.getByRole('button', { name: 'Start match' }).click()
  await expect(page.locator('.setup h2')).toContainText('set up')
  const frame = await box(page, '.board-frame')
  // A point on the pitch itself, clear of the setup panel over part of it.
  const [x, y] = await page.evaluate(() => {
    for (const hex of document.querySelectorAll('[data-hex]')) {
      const b = hex.getBoundingClientRect()
      const [cx, cy] = [b.x + b.width / 2, b.y + b.height / 2]
      const near = [cx - 60, cx + 60].every((px) => document.elementFromPoint(px, cy)?.closest('.board'))
      if (near && document.elementFromPoint(cx, cy)?.closest('.board')) return [cx, cy]
    }
    throw new Error('no clear point on the pitch')
  })
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: string, points: Point[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([px, py], id) => ({ x: px, y: py, id })) })
  await touch('touchStart', [[x - 20, y], [x + 20, y]])
  for (let i = 1; i <= 8; i++) await touch('touchMove', [[x - 20 - i * 5, y], [x + 20 + i * 5, y]])
  await touch('touchEnd', [])

  await expect(page.locator('.board-frame')).toHaveAttribute('data-zoomed', 'true')
  expect((await box(page, '.board-zoom')).width).toBeGreaterThan(frame.width * 1.5)
  expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1)
})
