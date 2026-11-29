import { expect, type Page, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { hex } from './helpers'

// The replay viewer (#188). The fixture is a v31 match between two Novice
// computers (#187), Orcs against Elves, seed 1: 692 commands, rounds starting
// after commands 17, 97, 162, 216, 279 and 331 in the first half and 399,
// 469, 516, 558, 596 and 637 in the second, and a 0–0 draw.

const FIXTURE = fileURLToPath(new URL('./fixtures/rules-v31-orcs-elves.json', import.meta.url))

const at = (page: Page) => page.locator('[data-replay-at]')
const when = (page: Page) => page.locator('[data-when]')
const button = (page: Page, id: string) => page.locator(`#${id}`)

async function importFixture(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start match' }).click()
  await page.locator('#import').setInputFiles(FIXTURE)
  await expect(page.locator('[data-replay]')).toBeVisible()
}

test('an imported match opens as a replay at the start, and steps back and forth (#188)', async ({ page }) => {
  await importFixture(page)
  await expect(at(page)).toHaveText('Command 0 of 692')
  await expect(when(page)).toHaveText('Rules v31 · Half 1 · Setup')
  await expect(page.locator('[data-score]')).toHaveText('0 – 0')
  await expect(button(page, 'replay-back')).toBeDisabled()
  // Nothing to play: no setup bench, no Undo, and a tap on the board only says so.
  await expect(page.locator('#undo')).toHaveCount(0)
  await expect(page.locator('[data-bench]')).toHaveCount(0)
  await hex(page, 5, 5).click()
  await expect(page.locator('.message')).toHaveText('This is a replay: step through it with the replay controls')

  for (let i = 0; i < 3; i++) await button(page, 'replay-forward').click()
  await expect(at(page)).toHaveText('Command 3 of 692')
  await button(page, 'replay-back').click()
  await expect(at(page)).toHaveText('Command 2 of 692')
  // The arrow keys step too.
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(at(page)).toHaveText('Command 4 of 692')
  await page.keyboard.press('ArrowLeft')
  await expect(at(page)).toHaveText('Command 3 of 692')
})

test('jumps to the start of the next and previous activation and round (#188)', async ({ page }) => {
  await importFixture(page)
  await button(page, 'replay-next-activation').click()
  await expect(at(page)).toHaveText('Command 17 of 692')
  await expect(when(page)).toHaveText('Rules v31 · Half 1 · Round 1')
  await button(page, 'replay-next-activation').click()
  await expect(at(page)).toHaveText('Command 24 of 692')
  await button(page, 'replay-prev-activation').click()
  await expect(at(page)).toHaveText('Command 17 of 692')

  await button(page, 'replay-next-round').click()
  await expect(at(page)).toHaveText('Command 97 of 692')
  await expect(when(page)).toHaveText('Rules v31 · Half 1 · Round 2')
  for (let i = 0; i < 5; i++) await button(page, 'replay-next-round').click()
  await expect(at(page)).toHaveText('Command 399 of 692')
  await expect(when(page)).toHaveText('Rules v31 · Half 2 · Round 1')
  // Back from a step into a round goes to its start, then to the round before.
  await button(page, 'replay-forward').click()
  await button(page, 'replay-prev-round').click()
  await expect(at(page)).toHaveText('Command 399 of 692')
  await button(page, 'replay-prev-round').click()
  await expect(at(page)).toHaveText('Command 331 of 692')
  await expect(when(page)).toHaveText('Rules v31 · Half 1 · Round 6')
})

test('Play steps forward by itself until paused, and the end offers Play on (#188)', async ({ page }) => {
  await importFixture(page)
  await button(page, 'replay-play').click()
  await expect(button(page, 'replay-play')).toHaveAttribute('aria-label', 'Pause')
  await expect(at(page)).toHaveText('Command 2 of 692', { timeout: 5_000 })
  await button(page, 'replay-play').click()
  await expect(button(page, 'replay-play')).toHaveAttribute('aria-label', 'Play')
  const paused = await at(page).textContent()
  await page.waitForTimeout(1_000)
  await expect(at(page)).toHaveText(paused!)

  // From the last round's start to the end.
  for (let i = 0; i < 12; i++) await button(page, 'replay-next-round').click()
  await expect(at(page)).toHaveText('Command 637 of 692')
  for (let i = 0; i < 55; i++) await page.keyboard.press('ArrowRight')
  await expect(at(page)).toHaveText('Command 692 of 692')
  await expect(when(page)).toContainText('Full time')
  await expect(page.locator('[data-score]')).toHaveText('0 – 0')
  await expect(button(page, 'replay-forward')).toBeDisabled()

  // Play on leaves the replay with the match as it ended, and Undo is back.
  await button(page, 'play-on').click()
  await expect(page.locator('[data-replay]')).toHaveCount(0)
  await expect(page.locator('#undo')).toBeVisible()
  await expect(page.locator('[data-score]')).toHaveText('0 – 0')
})

test('Leave replay goes back to the start screen (#188)', async ({ page }) => {
  await importFixture(page)
  await button(page, 'replay-leave').click()
  await expect(page.getByRole('button', { name: 'Start match' })).toBeVisible()
})

test('Load replay on the start screen opens a match file as a replay (#188)', async ({ page }) => {
  await page.goto('/')
  await page.locator('#replay-file').setInputFiles(FIXTURE)
  await expect(page.locator('[data-replay]')).toBeVisible()
  await expect(at(page)).toHaveText('Command 0 of 692')
})

test('Load replay says why a file is not a match file, and stays on the start screen (#188)', async ({ page }) => {
  await page.goto('/')
  await page.locator('#replay-file').setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": 1}') })
  await expect(page.locator('.start-replay .message')).toContainText('not an OrcBall match file')
  await expect(page.getByRole('button', { name: 'Start match' })).toBeVisible()
})
