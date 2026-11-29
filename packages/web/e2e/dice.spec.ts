import { expect, test } from '@playwright/test'
import { action, declare, expectLog, hex, setUp, startWithElvesKicking, tapPlayer } from './helpers'

// Dice (#307): a die tumbles, large, in the middle of the rolling team's half, in
// its colour, then the face rolled shows on top of it in white and fades.

const BLACK_ORC = 'home-black-orc-1'
const ELF = 'away-lineman-1'

test('a Tackle: a red die tumbles in the Orcs’ half, then the face rolled shows on it and fades (#307)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 10, 5]])
  await setUp(page, [['Black Orc 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLACK_ORC)
  await expect(page.locator('[data-round-banner], [data-centre-banner]')).toHaveCount(0, { timeout: 5_000 })
  await tapPlayer(page, BLACK_ORC)
  await action(page, 'Block').click()
  await tapPlayer(page, ELF)
  await declare(page, 'Tackle')
  const die = page.locator('[data-die="home"]').first()
  await expect(die).toHaveAttribute('data-for', BLACK_ORC)
  await expect(die.locator('svg.die image')).toHaveAttribute('href', /dice\/red\.png/)
  await page.screenshot({ path: test.info().outputPath('tumbling.png') })
  // Then the face rolled.
  const face = await die.getAttribute('data-face')
  await expect(die.locator('.die-face')).toHaveText(face!)
  await page.screenshot({ path: test.info().outputPath('face.png'), style: '.board-prompt { visibility: hidden }' })
  // Gone a moment later.
  await expect(page.locator('[data-die]')).toHaveCount(0, { timeout: 4_000 })
})

test('the dice can be switched off in the menu (#307)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 10, 5]])
  await setUp(page, [['Black Orc 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLACK_ORC)
  await page.locator('#menu-button').click()
  await page.locator('#dice').click()
  await tapPlayer(page, BLACK_ORC)
  await action(page, 'Block').click()
  await tapPlayer(page, ELF)
  await declare(page, 'Tackle')
  await expectLog(page, /Tackle [0-9]+\+.*: rolled/)
  await expect(page.locator('[data-die]')).toHaveCount(0)
})
