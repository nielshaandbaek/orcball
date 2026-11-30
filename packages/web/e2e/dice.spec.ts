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

test('a Dodge on the way: its die shows, and he stops in the hex he dodged into before walking on', async ({ page }) => {
  const BLITZER = 'home-blitzer-1'
  await startWithElvesKicking(page, 'rules-v11')
  await setUp(page, [['Lineman 1', 10, 5]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)
  await expect(page.locator('[data-round-banner], [data-centre-banner]')).toHaveCount(0, { timeout: 5_000 })
  // The Orcs Wait; the Elf Lineman, marked by the Blitzer, walks away to (13,5), dodging out of the first hex.
  await page.getByRole('button', { name: 'Wait', exact: true }).click()
  await tapPlayer(page, ELF)
  await action(page, 'Move').click()
  await hex(page, 13, 5).click()
  await page.locator('.board-prompt').getByRole('button', { name: /^Dodge \(\d+%\)$/ }).click()
  // The die for his Dodge, while he is still in the hex he dodged into: 1 MA used, not the whole path.
  await expect(page.locator('[data-die="away"]').first()).toHaveAttribute('data-for', ELF)
  await expect(page.locator('.card.active')).toContainText('MA used 1 of')
  // Then on along the rest of the path.
  await expect(page.locator('.card.active')).toContainText('MA used 3 of')
})

test('a Dodge re-rolled with Momentum: once it succeeds he walks on along the rest of the path', async ({ page }) => {
  // Seed 1: the Orcs Blitzer's Dodge 6+ fails with a 4, and the re-roll is a 9.
  const BLITZER = 'home-blitzer-1'
  await startWithElvesKicking(page, 'rules-v11')
  await setUp(page, [['Lineman 1', 10, 5]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)
  await expect(page.locator('[data-round-banner], [data-centre-banner]')).toHaveCount(0, { timeout: 5_000 })
  await tapPlayer(page, BLITZER)
  await action(page, 'Move').click()
  await hex(page, 6, 5).click()
  await page.locator('.board-prompt').getByRole('button', { name: /^Dodge \(\d+%\)$/ }).click()
  await page.getByRole('button', { name: 'Re-roll (1 Momentum)' }).click()
  await expectLog(page, 'Dodge 6+: rolled 9, success')
  await expect(page.locator('.card.active')).toContainText('MA used 3 of 6')
})
