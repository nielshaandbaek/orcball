import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { token } from './helpers'

// A player taken off the pitch stays where he fell until his fall is over and
// his icon has shown, then fades out (#303). Command 39 of the fixture's match
// is a follow-up after which the Elves' Dancer 1 is knocked down and injured.

const FIXTURE = fileURLToPath(new URL('./fixtures/rules-v31-orcs-elves.json', import.meta.url))
const DANCER = 'away-dancer-1'

test('an injured player lies where he fell under his icon, then fades out (#303)', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start match' }).click()
  await page.locator('#import').setInputFiles(FIXTURE)
  await expect(page.locator('[data-replay]')).toBeVisible()
  for (let i = 0; i < 38; i++) await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-replay-at]')).toHaveText('Command 38 of 692')
  await expect(token(page, DANCER)).toHaveCount(1)

  await page.keyboard.press('ArrowRight')
  // Off the pitch in the game, but still on the board: lying, with his injury icon over him.
  await expect(token(page, DANCER)).toHaveCount(0)
  const leaving = page.locator(`[data-leaving="${DANCER}"]`)
  await expect(leaving).toHaveCount(1)
  await expect(leaving.locator('[data-anim]')).toHaveAttribute('data-anim', 'falling')
  await expect(page.locator(`[data-event-icon="injured"][data-for="${DANCER}"]`)).toHaveCount(1)
  // Then he's gone, and so is the icon.
  await expect(leaving).toHaveCount(0, { timeout: 5_000 })
  await expect(page.locator(`[data-event-icon][data-for="${DANCER}"]`)).toHaveCount(0)
})
