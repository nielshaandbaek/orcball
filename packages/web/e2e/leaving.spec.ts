import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { token } from './helpers'

// A player taken off the pitch stays where he fell until his fall is over and
// his icon has shown, then fades out (#303), or, Out or a Casualty, goblin
// stretcher bearers carry him off (#317). Command 39 of the fixture's match
// is a follow-up after which the Elves' Dancer 1 is knocked down and injured.

const FIXTURE = fileURLToPath(new URL('./fixtures/rules-v23-orcs-elves.json', import.meta.url))
const DANCER = 'away-dancer-1'

test('an injured player lies where he fell under his icon, then fades out (#303)', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start match' }).click()
  await page.locator('#import').setInputFiles(FIXTURE)
  await expect(page.locator('[data-replay]')).toBeVisible()
  for (let i = 0; i < 38; i++) await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-replay-at]')).toHaveText('Command 38 of 534')
  await expect(token(page, DANCER)).toHaveCount(1)

  await page.keyboard.press('ArrowRight')
  // Off the pitch in the game, but still on the board: lying, with his injury icon over him.
  await expect(token(page, DANCER)).toHaveCount(0)
  const leaving = page.locator(`[data-leaving="${DANCER}"]`)
  await expect(leaving).toHaveCount(1)
  await expect(leaving.locator('[data-anim]')).toHaveAttribute('data-anim', 'falling')
  await expect(page.locator(`[data-event-icon="injured"][data-for="${DANCER}"]`)).toHaveCount(1)
  // The stretcher runs on, he's put on it, and it carries him off the board (#317).
  const stretcher = page.locator(`[data-stretcher="${DANCER}"]`)
  await expect(stretcher).toHaveCount(1, { timeout: 3_000 })
  await expect(stretcher.locator(`[data-patient="${DANCER}"] [data-anim]`)).toHaveAttribute('data-anim', 'falling', { timeout: 3_000 })
  await page.screenshot({ path: test.info().outputPath('stretcher.png') })
  // Off his hex once he's on the stretcher, and the icon is gone.
  await expect(leaving).toHaveCount(0, { timeout: 5_000 })
  await expect(page.locator(`[data-event-icon][data-for="${DANCER}"]`)).toHaveCount(0)
  await expect(stretcher).toHaveCount(0, { timeout: 5_000 })
})

test('with initials instead of sprites he just fades out, no stretcher (#317)', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start match' }).click()
  await page.locator('#import').setInputFiles(FIXTURE)
  await expect(page.locator('[data-replay]')).toBeVisible()
  await page.locator('#menu-button').click()
  await page.locator('#icons').click()
  for (let i = 0; i < 39; i++) await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-replay-at]')).toHaveText('Command 39 of 534')
  await expect(page.locator(`[data-leaving="${DANCER}"]`)).toHaveCount(1)
  await expect(page.locator(`[data-leaving="${DANCER}"]`)).toHaveCount(0, { timeout: 5_000 })
  await expect(page.locator('[data-stretcher]')).toHaveCount(0)
})
