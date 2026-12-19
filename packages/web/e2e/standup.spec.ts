import { expect, type Page, test } from '@playwright/test'
import { action, declare, expectLog, hex, setUp, startWithElvesKicking, tapPlayer, token } from './helpers'

// Standing up without a pop-up (#335): a prone player stands up when the coach
// taps a hex for him to go to, or taps him himself; his controls open on the next tap.

const BRUTE = 'home-brute-1'
const ELF = 'away-thrower-1'

/** The Brute Tackles the Elf Thrower, who ends up down at (11,5); then it's the Elves' go. */
async function elfDown(page: Page): Promise<void> {
  await startWithElvesKicking(page)
  await setUp(page, [['Thrower 1', 10, 5]])
  await setUp(page, [['Brute 1', 9, 5]])
  // A kick at (2,1) goes out too; with the dice that follow, the Brute's Tackle lands.
  await hex(page, 2, 1).click()
  await tapPlayer(page, BRUTE)
  await tapPlayer(page, BRUTE)
  await action(page, 'Block').click()
  await tapPlayer(page, ELF)
  await declare(page, 'Tackle')
  await hex(page, 11, 5).click()
  await page.locator('.board-prompt').getByRole('button', { name: 'Stay' }).click()
  await expectLog(page, 'Elves Thrower 1 is knocked down')
  await expect(page.locator('.team-box.on-go .team-name')).toHaveText('Elves')
  await expect(token(page, ELF)).toHaveClass(/\bprone\b/)
}

test('a prone player stands up and moves with one tap on a hex, no pop-up first (#335)', async ({ page }) => {
  await elfDown(page)
  await tapPlayer(page, ELF)
  await action(page, 'Move').click()
  // No pop-up with Stand up: the board says what to do.
  await expect(page.locator('[data-player-prompt="activation"]')).toHaveCount(0)
  await expect(page.locator('.message')).toContainText('Tap a hex to stand up and move there')
  await hex(page, 12, 5).click()
  await expectLog(page, 'Elves Thrower 1 stands up')
  await expect(token(page, ELF)).not.toHaveClass(/\bprone\b/)
  // Half his MA (rounded up) to stand up, and one step.
  await expect(page.locator('.board-frame.walking')).toHaveCount(0)
  await expect(page.locator('.card.active')).toContainText('MA used 4 of 6')
})

test('tapping the prone player himself stands him up; tapping again opens End activation (#335)', async ({ page }) => {
  await elfDown(page)
  await tapPlayer(page, ELF)
  await action(page, 'Move').click()
  await tapPlayer(page, ELF)
  await expectLog(page, 'Elves Thrower 1 stands up')
  await expect(token(page, ELF)).not.toHaveClass(/\bprone\b/)
  await expect(page.locator('[data-player-prompt="activation"]')).toHaveCount(0)
  await tapPlayer(page, ELF)
  await expect(page.locator('[data-player-prompt="activation"]').getByRole('button', { name: 'End activation' })).toBeEnabled()
})
