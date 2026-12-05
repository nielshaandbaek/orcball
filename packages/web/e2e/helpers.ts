import { expect, type Locator, type Page } from '@playwright/test'

// Helpers for driving a match through the UI. Seed 1 is fixed throughout:
// with the coin toss answered so that the Elves kick off, a kick at the Orcs'
// corner (1,1) goes out for a touchback.

export const SEED = 1

export const hex = (page: Page, col: number, row: number) => page.locator(`[data-hex="${col},${row}"]`)
export const token = (page: Page, playerId: string) => page.locator(`[data-player="${playerId}"]`)

/** Start a match and answer the coin toss so that the Elves (away) kick off. */
export async function startWithElvesKicking(page: Page, rules = 'rules-v10'): Promise<void> {
  await page.goto('/')
  await page.selectOption('#config', rules)
  await page.fill('#seed', String(SEED))
  await page.getByRole('button', { name: 'Start match' }).click()
  const prompt = (await page.locator('.decision').textContent())!
  const elvesWon = prompt.includes('Away')
  await page.locator('.decision').getByRole('button', { name: elvesWon ? 'Kick off' : 'Receive' }).click()
  await expect(page.locator('.setup h2')).toHaveText('Elves set up (kicking)')
}

/** Place players by bench name (e.g. "Lineman 1") on hexes, then end setup. */
export async function setUp(page: Page, placements: [string, number, number][]): Promise<void> {
  for (const [name, col, row] of placements) {
    await page.locator('[data-bench]', { hasText: name }).click()
    await hex(page, col, row).click()
  }
  await page.getByRole('button', { name: 'End setup' }).click()
}

/** Tap a player's token (the token sits over its hex). */
/** An action in the selected player's pop-up (the bar no longer lists them, #128). */
export function action(page: Page, name: string) {
  return page.locator('[data-player-prompt="actions"]').getByRole('button', { name, exact: true })
}

export async function tapPlayer(page: Page, playerId: string): Promise<void> {
  await ballLanded(page)
  await blockPlayed(page)
  await token(page, playerId).click()
}

/** Wait for a block to have played out (#336): the board waits for it, so a test must too. */
export async function blockPlayed(page: Page): Promise<void> {
  await expect(page.locator('[data-staging]')).toHaveCount(0, { timeout: 10_000 })
}

/** Wait for the ball to come to rest (#171): taps on the board wait while it's in the air, so a test must too. */
export async function ballLanded(page: Page): Promise<void> {
  await expect(page.locator('.ball-flight')).toHaveCount(0, { timeout: 10_000 })
}

/** Send the foul whose odds are shown (#180), or the block with its Shove or Tackle (#189). */
export async function declare(page: Page, name: 'Foul' | 'Shove' | 'Tackle'): Promise<void> {
  await page.locator('[data-declare]').getByRole('button', { name: new RegExp(`^${name}`) }).click()
}

export async function centre(page: Page, playerId: string): Promise<string> {
  const circle = token(page, playerId).locator('circle')
  return `${await circle.getAttribute('cx')},${await circle.getAttribute('cy')}`
}

/**
 * A control of the active player's activation (End activation, Cancel, Aim pass, Stand up, Leap), in
 * his pop-up on the board (#253): tapping him opens it if it isn't open already.
 */
export async function activationControl(page: Page, name: string): Promise<Locator> {
  const prompt = page.locator('[data-player-prompt="activation"]')
  if (!(await prompt.isVisible())) {
    await ballLanded(page)
    await page.locator('.token.selected').first().click()
  }
  return prompt.getByRole('button', { name, exact: true })
}

/** Open the match log (#127) from the log bar under the board (#253), run the checks on its lines, and close it again. */
export async function inLog(page: Page, check: (lines: Locator) => Promise<void>): Promise<void> {
  await page.locator('[data-log-ticker]').click()
  try {
    await check(page.locator('.log-lines'))
  } finally {
    await page.locator('#log-close').click()
  }
}

/** The match log contains this text. */
export async function expectLog(page: Page, text: string | RegExp): Promise<void> {
  await inLog(page, (lines) => expect(lines).toContainText(text))
}
